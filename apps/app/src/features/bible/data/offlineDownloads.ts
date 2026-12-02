// Download explícito e retomável. Nenhum acesso à rede faz parte da fonte de leitura.
// Capítulos em staging ficam invisíveis até a publicação atômica dos metadados locais.
import { BIBLE_BOOKS, type BibleTextSource, type Translation } from '@glife/domain/bible';
import { nowIso, type LocalDb, type LocalQueries } from '@glife/domain/core';

import { UserFacingError } from '@/shared/lib/errorText';

import { createOnlineText } from './onlineText';
import { DOWNLOADABLE_TRANSLATIONS, downloadedTranslation } from './translationCatalog';

const CHAPTERS = BIBLE_BOOKS.flatMap((b) => Array.from({ length: b.chapters }, (_, i) => ({ book: b.code, chapter: i + 1 })));
const KEYS = new Set(CHAPTERS.map((c) => `${c.book}.${c.chapter}`));
export const DOWNLOAD_CHAPTERS = CHAPTERS.length;

export interface DownloadProgress {
  done: number;
  total: number;
  book: string;
  chapter: number;
}

export interface OfflineDownloads {
  progress(id: string): Promise<number>;
  download(id: string, onProgress?: (progress: DownloadProgress) => void, signal?: AbortSignal): Promise<Translation>;
}

function validVerses(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 176 && value.every((v) => typeof v === 'string') && value.some((v) => v.trim());
}

export function createOfflineDownloads(db: LocalDb, source: BibleTextSource = createOnlineText(), options: { concurrency?: 2 | 4 } = {}): OfflineDownloads {
  let running = false;
  const savedChapters = async (id: string, queries: LocalQueries = db) => {
    const rows = await queries.getAll<{ book: string; chapter: number; verses: string }>('SELECT book, chapter, verses FROM bible_local_chapters WHERE translation_id = ?', [id]);
    const saved = new Set<string>();
    for (const row of rows) {
      const key = `${row.book}.${row.chapter}`;
      try { if (KEYS.has(key) && validVerses(JSON.parse(row.verses))) saved.add(key); } catch { /* Capítulo inválido será baixado novamente. */ }
    }
    return saved;
  };

  return {
    async progress(id) {
      return (await savedChapters(id)).size;
    },
    async download(id, onProgress, signal) {
      const catalog = DOWNLOADABLE_TRANSLATIONS.find((t) => t.id === id);
      const translation = downloadedTranslation(id);
      if (!catalog || !translation) throw new UserFacingError('Tradução não encontrada para download.');
      if (running) throw new UserFacingError('Já há um download em andamento. Aguarde ou pause antes de iniciar outro.');
      running = true;
      const controller = new AbortController();
      const abort = () => controller.abort();
      signal?.addEventListener('abort', abort, { once: true });
      const check = () => { if (signal?.aborted || controller.signal.aborted) throw new UserFacingError('Download pausado. Você pode continuar depois.'); };
      try {
        check();
        const installed = await db.getAll<{ id: string; abbr: string }>('SELECT id, abbr FROM bible_local_translations');
        if (installed.some((t) => t.id === id)) return translation;
        if (installed.some((t) => t.abbr.toUpperCase() === catalog.abbr)) throw new UserFacingError(`Já existe uma tradução ${catalog.abbr} neste aparelho.`);
        const saved = await savedChapters(id);
        const missing = CHAPTERS.filter((c) => !saved.has(`${c.book}.${c.chapter}`));
        let done = saved.size;
        let cursor = 0;
        let failure: unknown;
        onProgress?.({ done, total: DOWNLOAD_CHAPTERS, ...(missing[0] ?? CHAPTERS[0]!) });
        const worker = async () => {
          try {
            while (cursor < missing.length) {
              check();
              const c = missing[cursor++]!;
              const verses = await source.chapter(catalog.upstreamId, c.book, c.chapter, controller.signal);
              check();
              if (!validVerses(verses)) throw new UserFacingError(`O capítulo ${c.book} ${c.chapter} veio incompleto. Continue o download para tentar novamente.`);
              await db.execute('INSERT OR REPLACE INTO bible_local_chapters (id, translation_id, book, chapter, verses) VALUES (?, ?, ?, ?, ?)', [
                `${id}.${c.book}.${c.chapter}`, id, c.book, c.chapter, JSON.stringify(verses),
              ]);
              done++;
              onProgress?.({ done, total: DOWNLOAD_CHAPTERS, ...c });
            }
          } catch (error) {
            failure ??= error;
            controller.abort();
            throw error;
          }
        };
        await Promise.allSettled(Array.from({ length: options.concurrency === 2 ? 2 : 4 }, worker));
        if (failure) throw failure;
        check();
        if (done !== DOWNLOAD_CHAPTERS) throw new UserFacingError('O download ainda não está completo. Continue para terminar.');
        await db.writeTransaction(async (tx) => {
          check();
          // Outra janela pode importar ou remover uma cópia enquanto a rede estava em uso.
          const latest = await tx.getAll<{ id: string; abbr: string }>('SELECT id, abbr FROM bible_local_translations');
          if (latest.some((t) => t.id !== id && t.abbr.toUpperCase() === catalog.abbr)) throw new UserFacingError(`Já existe uma tradução ${catalog.abbr} neste aparelho.`);
          if ((await savedChapters(id, tx)).size !== DOWNLOAD_CHAPTERS) throw new UserFacingError('Os capítulos salvos mudaram em outra janela. Continue o download para completar.');
          if (latest.some((t) => t.id === id)) return;
          await tx.execute('INSERT INTO bible_local_translations (id, abbr, name, created_at) VALUES (?, ?, ?, ?)', [id, translation.abbr, translation.name, nowIso()]);
          check();
        });
        return translation;
      } finally {
        signal?.removeEventListener('abort', abort);
        running = false;
      }
    },
  };
}
