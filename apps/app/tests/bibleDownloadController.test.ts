import { describe, expect, it, vi } from 'vitest';
import type { Translation } from '@glife/domain/bible';
import type { LocalDb } from '@glife/domain/core';

import { createDownloadController } from '../src/features/bible/data/downloadController';
import { createOfflineDownloads, DOWNLOAD_CHAPTERS, type DownloadProgress, type OfflineDownloads } from '../src/features/bible/data/offlineDownloads';
import { createImportedText } from '../src/features/bible/data/importedText';
import { bibleLocalTables } from '../src/features/bible/data/schema';
import { createSqliteLocalDb } from './support/sqliteLocalDb';
import { UserFacingError } from '../src/shared/lib/errorText';

function deferred<T = void>() {
  let resolve!: (v: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}
const installed: Translation = { id: 'offline-nvi', abbr: 'NVI', name: 'Teste', source: 'downloaded', credit: null };
const progress = (done: number): DownloadProgress => ({ done, total: DOWNLOAD_CHAPTERS, book: 'GEN', chapter: 1 });

describe('downloads pertencem à sessão, sem depender da tela', () => {
  it('pausar após confirmação no banco não oculta uma tradução já instalada', async () => {
    const ack = deferred<Translation>();
    const service = createDownloadController({ progress: async () => 0, download: async (_id, report) => { report?.(progress(DOWNLOAD_CHAPTERS)); return ack.promise; } });
    await service.setSession('u1'); const job = service.start('offline-nvi'); await Promise.resolve();
    const paused = service.pause(); ack.resolve(installed); await paused; await job;
    expect(service.getSnapshot().completed).toEqual(installed);
  });
  it('continua sem assinante, reabre com progresso e publica sem trocar tradução', async () => {
    const done = deferred<Translation>(); let report!: (p: DownloadProgress) => void; let signal!: AbortSignal;
    const repo: OfflineDownloads = { progress: async () => 3, download: vi.fn(async (_id, cb, abort) => { report = cb!; signal = abort!; return done.promise; }) };
    const service = createDownloadController(repo); await service.setSession('u1');
    const leave = service.subscribe(() => {}); const job = service.start('offline-nvi'); await Promise.resolve();
    report(progress(4)); leave(); report(progress(5));
    expect(signal.aborted).toBe(false); expect(service.getSnapshot().saved['offline-nvi']).toBe(5);
    const listener = vi.fn(); const back = service.subscribe(listener);
    done.resolve(installed); await job;
    expect(service.getSnapshot()).toMatchObject({ transfer: null, completed: installed });
    expect(listener).toHaveBeenCalled(); back();
  });
  it('pausa e retoma os capítulos persistidos, sem publicar tradução parcial', async () => {
    const db = await createSqliteLocalDb(bibleLocalTables); let calls = 0;
    const service = createDownloadController(createOfflineDownloads(db, { translations: async () => [], chapter: async () => { calls++; return ['Artificial']; } }));
    await service.setSession('u1');
    const sub = service.subscribe(() => { if ((service.getSnapshot().transfer?.done ?? 0) >= 4) void service.pause(); });
    await service.start('offline-nvi'); sub();
    const saved = service.getSnapshot().saved['offline-nvi']!;
    expect(saved).toBeGreaterThanOrEqual(4); expect(await createImportedText(db).translations()).toEqual([]);
    const alreadyFetched = calls; await service.start('offline-nvi');
    expect(calls - alreadyFetched).toBe(DOWNLOAD_CHAPTERS - saved);
    expect(service.getSnapshot().completed?.id).toBe('offline-nvi');
  });
  it.each(['fetch', 'write'])('drena %s atrasado antes de permitir limpar banco e ignora callbacks antigos', async (phase) => {
    const db = await createSqliteLocalDb(bibleLocalTables);
    const entered = deferred(); const release = deferred(); let writes = 0;
    const delayed: LocalDb = { ...db, execute: async (...args) => {
      if (phase === 'write' && args[0].startsWith('INSERT OR REPLACE')) { entered.resolve(); await release.promise; }
      writes++; return db.execute(...args);
    } };
    const service = createDownloadController(createOfflineDownloads(delayed, { translations: async () => [], chapter: async () => {
      if (phase === 'fetch') { entered.resolve(); await release.promise; }
      return ['Artificial'];
    } }));
    await service.setSession('u1'); const job = service.start('offline-nvi'); await entered.promise;
    let cleared = false; const drain = service.cancelAndDrain().then(() => { cleared = true; });
    await Promise.resolve(); expect(cleared).toBe(false);
    release.resolve(); await drain; await job;
    const atClear = writes; await Promise.resolve(); expect(writes).toBe(atClear);
    expect(service.getSnapshot()).toMatchObject({ ready: false, saved: {}, transfer: null, completed: null });
    expect(await createImportedText(db).translations()).toEqual([]);
    await service.start('offline-bkj'); expect(writes).toBe(atClear);
  });
  it('trocar sessão aguarda o trabalho anterior e nunca aplica seu resultado na nova sessão', async () => {
    const done = deferred<Translation>();
    let report!: (p: DownloadProgress) => void;
    const repo: OfflineDownloads = { progress: async () => 0, download: async (_id, cb) => { report = cb!; return done.promise; } };
    const service = createDownloadController(repo); await service.setSession('u1');
    const old = service.start('offline-nvi'); await Promise.resolve();
    const newSession = service.setSession('u2');
    report(progress(30)); done.resolve(installed); await old; await newSession;
    expect(service.getSnapshot()).toMatchObject({ ready: true, transfer: null, completed: null });
    expect(service.getSnapshot().saved['offline-nvi']).toBe(0);
  });
  it('erro mantém progresso recuperável e não publica conclusão; só uma transferência é iniciada', async () => {
    const repo: OfflineDownloads = { progress: async () => 2, download: vi.fn(async (_id, cb) => { cb?.(progress(3)); throw new UserFacingError('Fonte indisponível'); }) };
    const service = createDownloadController(repo); await service.setSession('u1');
    const job = service.start('offline-nvi'); await service.start('offline-bkj'); await job;
    expect(repo.download).toHaveBeenCalledTimes(1);
    expect(service.getSnapshot()).toMatchObject({ transfer: null, completed: null, error: { id: 'offline-nvi', message: 'Fonte indisponível' }, saved: { 'offline-nvi': 3 } });
  });
  it('atualiza contagem depois de remover cópia e não expõe erro técnico', async () => {
    let saved = 8;
    const service = createDownloadController({ progress: async () => saved, download: async () => { throw new Error('SQLite secreto https://internal.invalid'); } });
    await service.setSession('u1'); expect(service.getSnapshot().saved['offline-nvi']).toBe(8);
    saved = 0; await service.refreshSaved(); expect(service.getSnapshot().saved['offline-nvi']).toBe(0);
    await service.start('offline-nvi'); expect(service.getSnapshot().error?.message).not.toMatch(/SQLite|https/);
  });
});
