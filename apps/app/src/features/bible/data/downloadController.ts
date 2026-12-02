import type { Translation } from '@glife/domain/bible';
import type { LocalDb } from '@glife/domain/core';

import { userReason } from '@/shared/lib/errorText';

import { createOfflineDownloads, DOWNLOAD_CHAPTERS, type DownloadProgress, type OfflineDownloads } from './offlineDownloads';
import { DOWNLOADABLE_TRANSLATIONS } from './translationCatalog';

export interface DownloadSnapshot {
  ready: boolean;
  saved: Readonly<Record<string, number>>;
  transfer: (DownloadProgress & { id: string; pausing: boolean }) | null;
  error: { id: string; message: string } | null;
  completed: Translation | null;
}

export interface BibleDownloadController {
  getSnapshot(): DownloadSnapshot;
  subscribe(listener: () => void): () => void;
  setSession(userId: string | null): Promise<void>;
  start(id: string): Promise<void>;
  pause(): Promise<void>;
  refreshSaved(): Promise<void>;
  cancelAndDrain(): Promise<void>;
}

const empty = (): DownloadSnapshot => ({ ready: false, saved: {}, transfer: null, error: null, completed: null });

export function createBibleDownloadController(db: LocalDb): BibleDownloadController {
  return createDownloadController(createOfflineDownloads(db));
}

/** A assinatura só observa. Sair de uma tela nunca cancela a transferência. */
export function createDownloadController(repository: OfflineDownloads): BibleDownloadController {
  let snapshot = empty();
  let session: string | null = null;
  let generation = 0;
  let setting = Promise.resolve();
  let job: { abort: AbortController; promise: Promise<void> } | null = null;
  const listeners = new Set<() => void>();
  const publish = (next: DownloadSnapshot) => { snapshot = next; listeners.forEach((fn) => fn()); };
  const readSaved = async () => Object.fromEntries(await Promise.all(DOWNLOADABLE_TRANSLATIONS.map(async (t) => [t.id, await repository.progress(t.id)] as const)));
  return {
    getSnapshot: () => snapshot,
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    setSession(userId) {
      if (session === userId) return setting;
      session = userId;
      const version = ++generation;
      const previous = job;
      previous?.abort.abort();
      publish(empty());
      setting = (async () => {
        await previous?.promise;
        if (version !== generation || !userId) return;
        try {
          const saved = await readSaved();
          if (version === generation) publish({ ...empty(), ready: true, saved });
        } catch (error) {
          if (version === generation) publish({ ...empty(), ready: true, error: { id: '', message: userReason(error) ?? 'Não deu para consultar os downloads neste aparelho.' } });
        }
      })();
      return setting;
    },
    start(id) {
      if (!session || !snapshot.ready || job) return job?.promise ?? Promise.resolve();
      const version = generation;
      const current = { abort: new AbortController(), promise: Promise.resolve() };
      job = current;
      current.promise = Promise.resolve().then(async () => {
        try {
          const completed = await repository.download(id, (progress) => {
            if (version !== generation) return;
            publish({ ...snapshot, saved: { ...snapshot.saved, [id]: progress.done }, transfer: { id, ...progress, pausing: current.abort.signal.aborted } });
          }, current.abort.signal);
          // O repositório só resolve após confirmar a instalação. Pausa tardia não desfaz o commit.
          if (version === generation) publish({ ...snapshot, completed, saved: { ...snapshot.saved, [id]: DOWNLOAD_CHAPTERS } });
        } catch (error) {
          if (version === generation && !current.abort.signal.aborted) publish({ ...snapshot, error: { id, message: userReason(error) ?? 'Não deu para concluir o download. Tente continuar.' } });
        } finally {
          if (job === current) job = null;
          if (version === generation) publish({ ...snapshot, transfer: null });
        }
      });
      publish({ ...snapshot, error: null, transfer: { id, done: snapshot.saved[id] ?? 0, total: DOWNLOAD_CHAPTERS, book: '', chapter: 0, pausing: false } });
      return current.promise;
    },
    pause() {
      if (job && !job.abort.signal.aborted) {
        job.abort.abort();
        if (snapshot.transfer) publish({ ...snapshot, transfer: { ...snapshot.transfer, pausing: true } });
      }
      return job?.promise ?? Promise.resolve();
    },
    async refreshSaved() {
      if (!session || job) return;
      const version = generation;
      const saved = await readSaved();
      if (version === generation && !job) publish({ ...snapshot, saved });
    },
    async cancelAndDrain() {
      session = null;
      ++generation;
      const previous = job;
      previous?.abort.abort();
      publish(empty());
      await previous?.promise;
    },
  };
}
