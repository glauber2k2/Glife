// Fila de envio das fotos: regras puras. O app executa o passo e conta o que aconteceu; aqui se decide o que vem depois.

export type QueuePause = 'auth' | 'space' | 'rejected';

export interface QueueEntry {
  /** id da foto */
  id: string;
  step: 'upload' | 'confirm';
  /** falhas desde a última vez que algo destravou */
  attempts: number;
  next_at: string;
  pause: QueuePause | null;
  created_at: string;
}

export type QueueOutcome = 'uploaded' | 'confirmed' | 'retry' | 'expired' | 'auth' | 'no_space' | 'rejected' | 'gone';
export type KickReason = 'timer' | 'online' | 'foreground' | 'session' | 'space' | 'manual';

const FIRST_DELAY_MS = 5_000;
const MAX_DELAY_MS = 900_000;

/** 5 s, dobrando, até 15 min. */
export function retryDelayMs(attempts: number): number {
  return Math.min(FIRST_DELAY_MS * 2 ** Math.max(0, attempts - 1), MAX_DELAY_MS);
}

export function newQueueEntry(id: string, now: Date): QueueEntry {
  const at = now.toISOString();
  return { id, step: 'upload', attempts: 0, next_at: at, pause: null, created_at: at };
}

const delayed = (now: Date, ms: number) => new Date(now.getTime() + ms).toISOString();

/** O próximo estado da foto na fila; null = sai da fila. */
export function advance(entry: QueueEntry, outcome: QueueOutcome, now: Date): QueueEntry | null {
  const attempts = entry.attempts + 1;
  switch (outcome) {
    case 'confirmed':
    case 'gone':
      return null;
    case 'uploaded':
      return { ...entry, step: 'confirm', next_at: now.toISOString(), pause: null };
    case 'retry':
      return { ...entry, attempts, next_at: delayed(now, retryDelayMs(attempts)) };
    case 'expired':
      // O primeiro pede outro endereço na hora; recusas seguidas passam a esperar, para não virar envio em laço.
      return { ...entry, step: 'upload', attempts, next_at: delayed(now, entry.attempts ? retryDelayMs(attempts) : 0), pause: null };
    case 'auth':
      return { ...entry, pause: 'auth' };
    case 'no_space':
      return { ...entry, pause: 'space' };
    case 'rejected':
      return { ...entry, pause: 'rejected' };
  }
}

const RELEASES: Record<KickReason, readonly (QueuePause | 'waiting')[]> = {
  timer: [],
  online: ['waiting'],
  foreground: ['waiting', 'space'],
  session: ['auth'],
  space: ['space'],
  manual: ['waiting', 'auth', 'space', 'rejected'],
};

/** O que esse motivo destrava; devolve só as entradas que mudaram. */
export function kick(entries: QueueEntry[], reason: KickReason, now: Date): QueueEntry[] {
  const at = now.toISOString();
  return entries
    .filter((e) => RELEASES[reason].includes(e.pause ?? 'waiting') && (e.pause !== null || Date.parse(e.next_at) > now.getTime()))
    .map((e) => ({ ...e, pause: null, next_at: at, attempts: reason === 'manual' ? 0 : e.attempts }));
}

/** Quanto falta para a vez dela. Espera maior que o teto só existe se o relógio do aparelho voltou: vale agora. */
function waitMs(entry: QueueEntry, now: Date): number {
  const ms = Date.parse(entry.next_at) - now.getTime();
  return ms > MAX_DELAY_MS ? 0 : Math.max(0, ms);
}

const active = (entries: QueueEntry[], trashed: ReadonlySet<string>) => entries.filter((e) => e.pause === null && !trashed.has(e.id));

/** A mais antiga pronta agora, ignorando as fotos na lixeira. */
export function nextEntry(entries: QueueEntry[], trashed: ReadonlySet<string>, now: Date): QueueEntry | null {
  const ready = active(entries, trashed).filter((e) => waitMs(e, now) === 0);
  return ready.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : 1))[0] ?? null;
}

/** Milissegundos até a próxima tentativa; null se nada espera por tempo. */
export function wakeIn(entries: QueueEntry[], trashed: ReadonlySet<string>, now: Date): number | null {
  const waits = active(entries, trashed).map((e) => waitMs(e, now));
  return waits.length ? Math.min(...waits) : null;
}
