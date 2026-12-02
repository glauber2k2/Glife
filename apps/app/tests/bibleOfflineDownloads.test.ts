import { BIBLE_BOOKS, combineSources, type BibleTextSource } from '@glife/domain/bible';
import type { LocalDb } from '@glife/domain/core';
import { describe, expect, it, vi } from 'vitest';

import { createImportedText } from '../src/features/bible/data/importedText';
import { createOfflineDownloads, DOWNLOAD_CHAPTERS } from '../src/features/bible/data/offlineDownloads';
import { bibleLocalTables } from '../src/features/bible/data/schema';
import { createTextIndex } from '../src/features/bible/data/textIndex';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const fakeSource = (): BibleTextSource => ({
  translations: async () => [],
  chapter: vi.fn(async (_id: string, book: string, chapter: number) => [`Texto artificial ${book} ${chapter}.`]),
});

describe('traduções instaladas para leitura offline', () => {
  it('quatro workers terminam a mesma fonte artificial em menos ciclos de espera que dois', async () => {
    const measure = async (concurrency: 2 | 4) => {
      const db = await createSqliteLocalDb(bibleLocalTables);
      // Uma rodada só libera os pedidos que já estavam em voo. Sem relógio ou rede real.
      let waiting: (() => void)[] = [];
      let finished = false;
      let rounds = 0;
      const source: BibleTextSource = { translations: async () => [], chapter: async () => {
        await new Promise<void>((resolve) => waiting.push(resolve));
        return ['Texto artificial'];
      } };
      const job = createOfflineDownloads(db, source, { concurrency }).download('offline-nvi').finally(() => { finished = true; });
      while (!finished) {
        if (waiting.length) { const current = waiting; waiting = []; rounds++; current.forEach((resolve) => resolve()); }
        await new Promise((resolve) => setImmediate(resolve));
      }
      await job;
      expect(await createImportedText(db).chapter('offline-nvi', 'REV', 22)).toEqual(['Texto artificial']);
      return rounds;
    };
    const two = await measure(2); const four = await measure(4);
    expect(two).toBe(595); expect(four).toBe(298);
  });
  it('instala todos os capítulos, preserva créditos e lê/pesquisa após recriar serviços sem usar rede', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const network = fakeSource();
    const download = createOfflineDownloads(db, network);
    const progress: number[] = [];
    const installed = await download.download('offline-nvi', (p) => progress.push(p.done));
    expect(DOWNLOAD_CHAPTERS).toBe(1189);
    expect(installed).toMatchObject({ id: 'offline-nvi', abbr: 'NVI', source: 'downloaded' });
    expect(installed.credit).toContain('Biblica');
    expect(progress.at(-1)).toBe(DOWNLOAD_CHAPTERS);
    expect(network.chapter).toHaveBeenCalledTimes(DOWNLOAD_CHAPTERS);
    const rows = await db.getAll<{ book: string; chapter: number }>('SELECT book, chapter FROM bible_local_chapters WHERE translation_id = ?', [installed.id]);
    expect(rows).toHaveLength(DOWNLOAD_CHAPTERS);
    expect(new Set(rows.map((r) => r.book))).toHaveProperty('size', BIBLE_BOOKS.length);

    const offline = combineSources(createImportedText(db));
    expect((await offline.translations())[0]).toMatchObject({ id: installed.id, source: 'downloaded', credit: installed.credit });
    expect(await offline.chapter(installed.id, 'JHN', 3)).toEqual(['Texto artificial JHN 3.']);
    expect((await createTextIndex(offline).search(installed.id, 'artificial', 'NT')).length).toBeGreaterThan(0);
    const disconnected: BibleTextSource = { translations: async () => [], chapter: vi.fn(async () => { throw new Error('Sem rede'); }) };
    expect(await createOfflineDownloads(db, disconnected).download(installed.id)).toEqual(installed);
    expect(disconnected.chapter).not.toHaveBeenCalled();
  });

  it('não publica download incompleto e retoma sem baixar novamente os capítulos já gravados', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const controller = new AbortController();
    const first = createOfflineDownloads(db, fakeSource());
    await expect(first.download('offline-bkj', (p) => { if (p.done >= 4) controller.abort(); }, controller.signal)).rejects.toThrow();
    expect(await createImportedText(db).translations()).toEqual([]);
    const saved = await db.getAll<{ book: string; chapter: number }>('SELECT book, chapter FROM bible_local_chapters');
    expect(saved.length).toBeGreaterThanOrEqual(4);
    expect(saved.length).toBeLessThan(DOWNLOAD_CHAPTERS);

    const network = fakeSource();
    const resumed = createOfflineDownloads(db, network);
    expect(await resumed.progress('offline-bkj')).toBe(saved.length);
    await resumed.download('offline-bkj');
    expect(network.chapter).toHaveBeenCalledTimes(DOWNLOAD_CHAPTERS - saved.length);
    for (const row of saved) expect(network.chapter).not.toHaveBeenCalledWith('online-bkj', row.book, row.chapter, expect.anything());
    expect((await createImportedText(db).translations())[0]).toMatchObject({ abbr: 'BKJ', source: 'downloaded' });
  });

  it('uma falha de capítulo não instala uma tradução nem apaga uma importação existente', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    await createImportedText(db).importTranslation({ abbr: 'TESTE', name: 'Tradução artificial', books: [{ book: 'JHN', chapters: [['Conservado']] }] }, []);
    const network = fakeSource();
    network.chapter = vi.fn(async () => { throw new Error('Fonte indisponível'); });
    await expect(createOfflineDownloads(db, network).download('offline-nvi')).rejects.toThrow('Fonte indisponível');
    expect((await createImportedText(db).translations()).map((t) => t.abbr)).toEqual(['TESTE']);
  });

  it('recusa capítulo vazio e sigla duplicada antes de publicar metadados', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const empty = fakeSource();
    empty.chapter = vi.fn(async () => []);
    await expect(createOfflineDownloads(db, empty).download('offline-bkj')).rejects.toThrow();
    expect(await createImportedText(db).translations()).toEqual([]);
    await createImportedText(db).importTranslation({ abbr: 'NVI', name: 'Minha cópia', books: [] }, []);
    const network = fakeSource();
    await expect(createOfflineDownloads(db, network).download('offline-nvi')).rejects.toThrow();
    expect(network.chapter).not.toHaveBeenCalled();
  });

  it('limita requisições a quatro e impede dois downloads simultâneos no mesmo serviço', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const controller = new AbortController();
    let release!: () => void;
    const barrier = new Promise<void>((resolve) => { release = resolve; });
    let active = 0;
    let peak = 0;
    const source: BibleTextSource = {
      translations: async () => [],
      chapter: async () => { active++; peak = Math.max(peak, active); await barrier; active--; return ['Texto artificial']; },
    };
    const service = createOfflineDownloads(db, source);
    const running = service.download('offline-bkj', (p) => { if (p.done >= 2) controller.abort(); }, controller.signal);
    const failure = expect(running).rejects.toThrow();
    await expect(service.download('offline-nvi')).rejects.toThrow();
    release();
    await failure;
    expect(peak).toBe(4);
    expect(peak).toBeGreaterThan(0);
    expect(await createImportedText(db).translations()).toEqual([]);
  });

  it('falha ao publicar reverte os metadados e permite concluir a instalação sem repetir a rede', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const broken: LocalDb = {
      ...db,
      writeTransaction: async (fn) => db.writeTransaction(async (tx) => { await fn(tx); throw new Error('Falha ao confirmar'); }),
    };
    await expect(createOfflineDownloads(broken, fakeSource()).download('offline-nvi')).rejects.toThrow('Falha ao confirmar');
    expect(await createImportedText(db).translations()).toEqual([]);
    const disconnected: BibleTextSource = { translations: async () => [], chapter: vi.fn(async () => { throw new Error('Sem rede'); }) };
    expect(await createOfflineDownloads(db, disconnected).download('offline-nvi')).toMatchObject({ source: 'downloaded' });
    expect(disconnected.chapter).not.toHaveBeenCalled();
  });

  it('retoma um capítulo salvo inválido e o substitui antes de publicar a tradução', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    await db.execute('INSERT INTO bible_local_chapters (id, translation_id, book, chapter, verses) VALUES (?, ?, ?, ?, ?)', ['offline-bkj.GEN.1', 'offline-bkj', 'GEN', 1, '{ inválido']);
    const service = createOfflineDownloads(db, fakeSource());
    expect(await service.progress('offline-bkj')).toBe(0);
    await service.download('offline-bkj');
    expect(await createImportedText(db).chapter('offline-bkj', 'GEN', 1)).toEqual(['Texto artificial GEN 1.']);
  });

  it('reconfere a sigla dentro da publicação quando outra janela importa durante o download', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const source = fakeSource();
    source.chapter = vi.fn(async (_id, book, chapter) => {
      if (book === 'REV' && chapter === 22) await createImportedText(db).importTranslation({ abbr: 'NVI', name: 'Importada em outra janela', books: [] }, []);
      return ['Texto artificial'];
    });
    await expect(createOfflineDownloads(db, source).download('offline-nvi')).rejects.toThrow();
    expect((await createImportedText(db).translations()).map((t) => t.name)).toEqual(['Importada em outra janela']);
  });

  it('não publica se outra janela remover o staging durante o download', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const source = fakeSource();
    source.chapter = vi.fn(async (_id, book, chapter) => {
      if (book === 'REV' && chapter === 22) await createImportedText(db).removeTranslation('offline-bkj');
      return ['Texto artificial'];
    });
    await expect(createOfflineDownloads(db, source).download('offline-bkj')).rejects.toThrow();
    expect(await createImportedText(db).translations()).toEqual([]);
  });

  it('a publicação é idempotente se outra janela já publicou o mesmo id completo', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const source = fakeSource();
    source.chapter = vi.fn(async (_id, book, chapter) => {
      if (book === 'REV' && chapter === 22) await db.execute('INSERT INTO bible_local_translations (id, abbr, name, created_at) VALUES (?, ?, ?, ?)', ['offline-bkj', 'BKJ', 'Bíblia King James Fiel 1611', '2026-12-01']);
      return ['Texto artificial'];
    });
    await expect(createOfflineDownloads(db, source).download('offline-bkj')).resolves.toMatchObject({ source: 'downloaded' });
    expect(await createImportedText(db).translations()).toHaveLength(1);
  });
});
