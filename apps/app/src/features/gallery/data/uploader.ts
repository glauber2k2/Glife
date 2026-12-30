// Enviador: executa, uma foto por vez, o passo que a fila manda. As regras (o que vem depois de cada resultado) são do
// domain; aqui só há rede, arquivos e o despertador da próxima tentativa.
import { advance, kick, nextEntry, retryDelayMs, wakeIn, type GalleryRepository, type KickReason, type MediaItem, type QueueEntry, type QueueOutcome } from '@glife/domain/gallery';

import type { MediaApi } from './mediaApi';
import type { MediaFiles, MediaPart } from './mediaFilesCore';

export type UploadPart = (url: string, part: MediaPart, onProgress: (sent: number) => void, signal: AbortSignal) => Promise<QueueOutcome>;

export interface Uploader {
  /** Avisa que algo mudou (rede, app aberto, foto nova…): olha a fila agora. */
  kick(reason: KickReason): void;
  /** 0 a 1 das fotos subindo agora */
  progress(): ReadonlyMap<string, number>;
  subscribe(listener: () => void): () => void;
  /** Resolve quando não há mais nada a fazer agora. */
  idle(): Promise<void>;
  /** Interrompe e não grava mais nada. */
  stop(): Promise<void>;
}

/** Sem resposta (ou sem nenhum byte enviado) por este tempo, desiste e tenta depois: um pedido mudo travaria a fila. */
const SILENCE_MS = 60_000;

export function createUploader(deps: {
  repo: GalleryRepository;
  files: MediaFiles;
  api: MediaApi;
  upload: UploadPart;
  /** só uma aba do navegador envia por vez */
  exclusive: <T>(fn: () => Promise<T>) => Promise<T>;
  now?: () => Date;
}): Uploader {
  const { repo, files, api, upload, exclusive, now = () => new Date() } = deps;
  const abort = new AbortController();
  const { signal } = abort;
  const listeners = new Set<() => void>();
  let progress: ReadonlyMap<string, number> = new Map();
  let reasons: KickReason[] = [];
  let running: Promise<void> | null = null;
  /** o trabalho em si, depois de ganhar a vez entre as abas */
  let working: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let failures = 0;

  const report = (id: string, value: number | null) => {
    const next = new Map(progress);
    if (value === null) {
      if (!next.delete(id)) return;
    } else next.set(id, value);
    progress = next;
    listeners.forEach((l) => l());
  };

  /** Executa até responder, calar por tempo demais ou o enviador parar. */
  async function answered<T>(run: (stop: AbortSignal, alive: () => void) => Promise<T>): Promise<T | 'retry'> {
    const own = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let halt = () => {};
    const halted = new Promise<'retry'>((resolve) => {
      halt = () => {
        own.abort();
        resolve('retry');
      };
    });
    const alive = () => {
      clearTimeout(timer);
      if (!own.signal.aborted) timer = setTimeout(halt, SILENCE_MS);
    };
    signal.addEventListener('abort', halt);
    alive();
    try {
      return await Promise.race([run(own.signal, alive), halted]);
    } finally {
      signal.removeEventListener('abort', halt);
      own.abort();
      clearTimeout(timer);
    }
  }

  async function send(media: MediaItem): Promise<QueueOutcome> {
    const [thumb, photo] = [await files.pendingPart(media.id, 'thumb'), await files.pendingPart(media.id, 'photo')];
    if (!thumb || !photo) return 'gone';
    const grant = await answered(() => api.reserve(media));
    if (typeof grant === 'string' || signal.aborted) return typeof grant === 'string' ? grant : 'retry';
    if (grant.status === 'stored') return 'uploaded';
    const total = thumb.bytes + photo.bytes;
    let before = 0;
    report(media.id, 0);
    for (const [part, url] of [[thumb, grant.thumb_url], [photo, grant.photo_url]] as const) {
      const outcome = await answered((stop, alive) =>
        upload(
          url,
          part,
          (sent) => {
            if (stop.aborted) return;
            alive();
            report(media.id, Math.min(1, (before + sent) / total));
          },
          stop,
        ),
      );
      if (outcome !== 'uploaded') return outcome;
      before += part.bytes;
    }
    return 'uploaded';
  }

  /** Continua na fila e sem a linha numa segunda leitura: não é um banco sendo limpo na saída da conta. */
  async function lostRow(id: string): Promise<boolean> {
    const s = await repo.snapshot();
    return s.queue.some((q) => q.id === id) && !s.media.some((m) => m.id === id) && !s.trashed.includes(id);
  }

  /**
   * A linha sumiu: excluída de vez por outro aparelho, ou a sincronização desfez uma gravação recusada. Só o servidor sabe,
   * e aqui pode estar a única cópia da foto: apaga só se ele disser que foi excluída; senão a linha volta.
   */
  async function askServer(id: string): Promise<QueueOutcome | 'restored'> {
    const record = await files.pendingRecord(id);
    if (!record) return 'gone';
    const grant = await answered(() => api.reserve(record));
    if (typeof grant === 'string') return grant;
    if (!signal.aborted) await repo.add(record);
    return 'restored';
  }

  /** Executa o passo da vez e grava o próximo. */
  async function step(entry: QueueEntry, media: MediaItem | undefined): Promise<void> {
    if (!media && !(await lostRow(entry.id))) return;
    let outcome: QueueOutcome;
    try {
      if (!media) {
        const answer = await askServer(entry.id);
        if (answer === 'restored') return;
        outcome = answer;
      } else if (entry.step === 'upload') outcome = await send(media);
      else {
        const result = await answered(() => api.confirm(entry.id));
        if (signal.aborted) return;
        if (typeof result !== 'string') {
          await repo.confirmUpload(entry.id, result);
          // Se falhar aqui, a próxima abertura arruma: a foto já está na nuvem.
          await files.settle(entry.id).catch(() => undefined);
          report(entry.id, null);
          return;
        }
        outcome = result;
      }
    } catch (e) {
      if (entry.step === 'confirm' && media) report(entry.id, null);
      if (isStorageError(e)) throw e;
      outcome = 'retry';
    }
    if (outcome !== 'uploaded') report(entry.id, null);
    if (signal.aborted) return;
    const next = advance(entry, outcome, now());
    if (next) return repo.saveQueue([next]);
    await repo.leaveQueue(entry.id);
    await files.remove(entry.id);
  }

  async function work(): Promise<void> {
    while (!signal.aborted) {
      const s = await repo.snapshot();
      const trashed = new Set(s.trashed);
      let { queue } = s;
      for (const reason of reasons.splice(0)) {
        const changed = new Map(kick(queue, reason, now()).map((e) => [e.id, e]));
        if (!changed.size) continue;
        queue = queue.map((e) => changed.get(e.id) ?? e);
        await repo.saveQueue([...changed.values()]);
      }
      if (signal.aborted) return;
      const entry = nextEntry(queue, trashed, now());
      if (!entry) {
        const ms = wakeIn(queue, trashed, now());
        if (ms !== null) wake(ms);
        return;
      }
      await step(entry, s.media.find((m) => m.id === entry.id));
      failures = 0;
    }
  }

  function wake(ms: number) {
    if (signal.aborted) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => start(), ms);
  }

  function start() {
    if (running || signal.aborted) return;
    if (timer) clearTimeout(timer);
    timer = null;
    running = exclusive(() => (working = work()))
      .catch(() => {
        // O banco ou o disco do aparelho falhou: espera antes de olhar a fila de novo.
        reasons = [];
        wake(retryDelayMs(++failures));
      })
      .finally(() => {
        running = working = null;
        if (reasons.length) start();
      });
  }

  return {
    kick(reason) {
      if (signal.aborted) return;
      reasons.push(reason);
      start();
    },
    progress: () => progress,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    async idle() {
      while (running && !signal.aborted) await running;
    },
    async stop() {
      abort.abort();
      if (timer) clearTimeout(timer);
      await working?.catch(() => undefined);
    },
  };
}

/** Falha ao gravar no banco do aparelho (não é falta de rede). */
const isStorageError = (e: unknown) => e instanceof Error && e.name === 'RepositoryError';
