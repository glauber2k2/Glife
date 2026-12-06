// Cache síncrono de capítulos em memória (LRU) com preparo antecipado: evita piscar "carregando" ao abrir o leitor
// ou trocar de capítulo. Falhas nunca ficam guardadas (a tentativa seguinte busca de novo).
import type { BibleTextSource } from '@glife/domain/bible';

export interface ChapterCache {
  /** Devolve os versículos já em memória, `null` se o capítulo não existe na tradução, ou `undefined` se ainda não foi lido. */
  peek(translationId: string, book: string, chapter: number): string[] | null | undefined;
  /** Lê o capítulo (ou reaproveita a leitura já em andamento) e guarda o resultado no cache. */
  get(translationId: string, book: string, chapter: number, options?: { fresh?: boolean }): Promise<string[] | null>;
  /** Dispara a leitura por trás sem propagar erro. */
  prefetch(translationId: string, book: string, chapter: number): void;
  /** Limpa o cache de uma tradução (ou de todas, sem argumento). */
  drop(translationId?: string): void;
}

const DEFAULT_MAX = 64;

export function createChapterCache(source: BibleTextSource, maxEntries = DEFAULT_MAX): ChapterCache {
  const entries = new Map<string, string[] | null>();
  const inflight = new Map<string, Promise<string[] | null>>();
  const keyOf = (translationId: string, book: string, chapter: number) => `${translationId}/${book}/${chapter}`;

  const touch = (key: string, value: string[] | null) => {
    entries.delete(key);
    entries.set(key, value);
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value;
      if (oldest === undefined) break;
      entries.delete(oldest);
    }
  };

  return {
    peek(translationId, book, chapter) {
      const key = keyOf(translationId, book, chapter);
      if (!entries.has(key)) return undefined;
      const value = entries.get(key) ?? null;
      touch(key, value);
      return value;
    },

    get(translationId, book, chapter, options) {
      const key = keyOf(translationId, book, chapter);
      if (options?.fresh) {
        entries.delete(key);
      } else if (entries.has(key)) {
        const value = entries.get(key) ?? null;
        touch(key, value);
        return Promise.resolve(value);
      }
      const running = inflight.get(key);
      if (running) return running;
      const promise = source.chapter(translationId, book, chapter).then(
        (verses) => {
          inflight.delete(key);
          touch(key, verses);
          return verses;
        },
        (err: unknown) => {
          inflight.delete(key);
          throw err;
        },
      );
      inflight.set(key, promise);
      return promise;
    },

    prefetch(translationId, book, chapter) {
      const key = keyOf(translationId, book, chapter);
      if (entries.has(key) || inflight.has(key)) return;
      void this.get(translationId, book, chapter).catch(() => {});
    },

    drop(translationId) {
      if (!translationId) {
        entries.clear();
        inflight.clear();
        return;
      }
      const prefix = `${translationId}/`;
      for (const k of entries.keys()) if (k.startsWith(prefix)) entries.delete(k);
      for (const k of inflight.keys()) if (k.startsWith(prefix)) inflight.delete(k);
    },
  };
}
