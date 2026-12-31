// O que os widgets guardam no aparelho: o retrato, a fila de ações que o banco ainda não recebeu e as escolhas do
// usuário. Tudo em série: dois toques seguidos (ou um toque durante a gravação do app) nunca se atropelam.
import { applyAction, keepOrder, parseAction, type WidgetAction } from './actions';
import { SNAPSHOT_VERSION, parseSnapshot, type WidgetSlices, type WidgetSnapshot } from './snapshot';

export interface WidgetStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Nota e álbum escolhidos em "Mostrar no widget"; null = o app escolhe. */
export interface WidgetChoice {
  note: string | null;
  album: string | null;
}

export interface QueuedAction {
  uid: string;
  owner: string;
  /** instante do toque (ISO) */
  at: string;
  action: WidgetAction;
}

export interface WidgetState {
  snapshot: WidgetSnapshot | null;
  /** valores de Investimentos à mostra */
  money: boolean;
  /** segredo do aparelho que o "Falar" leva no endereço */
  voiceKey: string;
  /** opacidade do fundo (0 a 100) dos widgets que fogem do padrão, pelo número do widget no aparelho */
  opacity: Readonly<Record<string, number>>;
}

export interface WidgetStore {
  read(): Promise<WidgetState>;
  /** Muda quando a conta sai: quem começou a publicar antes não grava mais. */
  epoch(): number;
  /** Junta as fatias novas às que já estavam. false = a conta saiu no meio. */
  publish(epoch: number, owner: string, slices: Partial<WidgetSlices>): Promise<boolean>;
  /** Mostra o resultado na hora e põe na fila. false = sem conta. */
  act(action: WidgetAction): Promise<boolean>;
  /** Entrega a fila ao banco, na ordem. `run` devolve false para tentar de novo depois. */
  drain(owner: string, run: (q: QueuedAction) => Promise<boolean>): Promise<void>;
  choice(): Promise<WidgetChoice>;
  choose(patch: Partial<WidgetChoice>): Promise<void>;
  toggleMoney(): Promise<void>;
  /** Opacidade do fundo de um widget; null = saiu da tela inicial, esquece. */
  setOpacity(widgetId: number, percent: number | null): Promise<void>;
  isVoiceKey(key: string): Promise<boolean>;
  /** Saiu da conta: nada do usuário fica (a opacidade é do aparelho e continua). */
  clear(): Promise<void>;
  /** Avisa quando há ação na fila ou escolha nova. */
  subscribe(listener: () => void): () => void;
}

const KEY = {
  snapshot: 'glife.widgets.snapshot',
  queue: 'glife.widgets.queue',
  choice: 'glife.widgets.choice',
  money: 'glife.widgets.money',
  voice: 'glife.widgets.voice',
  opacity: 'glife.widgets.opacity',
} as const;

const parse = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const SOLID = 100;

export function parseOpacity(raw: string | null): Record<string, number> {
  const saved = parse(raw);
  if (typeof saved !== 'object' || saved === null) return {};
  return Object.fromEntries(Object.entries(saved).filter(([id, v]) => /^\d+$/.test(id) && typeof v === 'number' && v >= 0 && v < SOLID));
}

export function parseQueue(raw: string | null): QueuedAction[] {
  const list = parse(raw);
  if (!Array.isArray(list)) return [];
  return list.flatMap((q: Partial<QueuedAction> | null) => {
    const action = parseAction(q?.action);
    return q && action && typeof q.uid === 'string' && typeof q.owner === 'string' && typeof q.at === 'string' ? [{ uid: q.uid, owner: q.owner, at: q.at, action }] : [];
  });
}

export function createWidgetStore(storage: WidgetStorage, newId: () => string, now: () => Date = () => new Date()): WidgetStore {
  let tail: Promise<unknown> = Promise.resolve();
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  };
  let epoch = 0;
  let draining: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const readSnapshot = async () => parseSnapshot(await storage.getItem(KEY.snapshot));
  const writeSnapshot = (s: WidgetSnapshot) => storage.setItem(KEY.snapshot, JSON.stringify(s));
  const readQueue = async () => parseQueue(await storage.getItem(KEY.queue));
  const writeQueue = (q: QueuedAction[]) => storage.setItem(KEY.queue, JSON.stringify(q));
  const readChoice = async (): Promise<WidgetChoice> => {
    const c = parse(await storage.getItem(KEY.choice)) as Partial<WidgetChoice> | null;
    const id = (v: unknown) => (typeof v === 'string' ? v : null);
    return { note: id(c?.note), album: id(c?.album) };
  };
  const readVoice = async () => {
    const saved = await storage.getItem(KEY.voice);
    if (saved) return saved;
    const key = newId();
    await storage.setItem(KEY.voice, key);
    return key;
  };

  async function runQueue(owner: string, run: (q: QueuedAction) => Promise<boolean>) {
    const started = epoch;
    for (const q of await serial(readQueue)) {
      if (epoch !== started) return;
      // De outra conta: nunca é aplicada nesta.
      if (q.owner === owner && !(await run(q))) return;
      await serial(async () => {
        if (epoch === started) await writeQueue((await readQueue()).filter((x) => x.uid !== q.uid));
      });
    }
  }

  return {
    read: () => serial(async () => ({ snapshot: await readSnapshot(), money: (await storage.getItem(KEY.money)) === '1', voiceKey: await readVoice(), opacity: parseOpacity(await storage.getItem(KEY.opacity)) })),
    epoch: () => epoch,
    publish: (at, owner, slices) =>
      serial(async () => {
        if (at !== epoch) return false;
        const saved = await readSnapshot();
        const prev = saved?.owner === owner ? saved : null;
        const next = { ...prev, ...slices, v: SNAPSHOT_VERSION, owner } satisfies WidgetSnapshot;
        if (slices.shopping) next.shopping = keepOrder(prev?.shopping, slices.shopping);
        const pending = (await readQueue()).filter((q) => q.owner === owner);
        await writeSnapshot(pending.reduce((s: WidgetSnapshot, q) => applyAction(s, q.action), next));
        return true;
      }),
    act: async (action) => {
      const done = await serial(async () => {
        const s = await readSnapshot();
        if (!s) return false;
        await writeQueue([...(await readQueue()), { uid: newId(), owner: s.owner, at: now().toISOString(), action }]);
        await writeSnapshot(applyAction(s, action));
        return true;
      });
      if (done) emit();
      return done;
    },
    drain: (owner, run) => (draining ??= runQueue(owner, run).finally(() => (draining = null))),
    choice: () => serial(readChoice),
    choose: async (patch) => {
      await serial(async () => storage.setItem(KEY.choice, JSON.stringify({ ...(await readChoice()), ...patch })));
      emit();
    },
    toggleMoney: () => serial(async () => storage.setItem(KEY.money, (await storage.getItem(KEY.money)) === '1' ? '0' : '1')),
    setOpacity: (widgetId, percent) =>
      serial(async () => {
        const { [String(widgetId)]: _old, ...rest } = parseOpacity(await storage.getItem(KEY.opacity));
        await storage.setItem(KEY.opacity, JSON.stringify(percent === null || percent >= SOLID ? rest : { ...rest, [widgetId]: Math.round(percent) }));
      }),
    isVoiceKey: (key) => serial(async () => !!key && key === (await storage.getItem(KEY.voice))),
    clear: () => {
      epoch += 1;
      return serial(async () => {
        for (const k of [KEY.snapshot, KEY.queue, KEY.choice, KEY.money]) await storage.removeItem(k);
      });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
