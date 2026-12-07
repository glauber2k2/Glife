// Memória e preferências do Glife (protótipo de 04/12/2026, "Ajustes do Glife"): o que ele guarda sobre o usuário
// (só com o "Guardar" dele), o jeito de responder e o contexto fixo. Sincronizados entre aparelhos.
import { z } from 'zod';

import { createEntity, guardRules, nowIso, parseOrThrow, repositoryErrorOf, restore as restoreEntity, softDelete, stampUpdate, type BaseEntity, type ErrorListener, type Listener, type RowStore, type Unsubscribe } from '../core/index.ts';

export const MEMORY_MAX = 200;
export const MEMORY_LIMIT = 200;
export const CUSTOM_STYLE_MAX = 400;
export const CONTEXT_MAX = 600;

export const AI_STYLE_IDS = ['direct', 'balanced', 'detailed', 'custom'] as const;
export type AiStyle = (typeof AI_STYLE_IDS)[number];

/** As opções da tela, com os textos do protótipo. */
export const AI_STYLES: readonly { id: AiStyle; title: string; description: string; example: string }[] = [
  { id: 'direct', title: 'Direto', description: 'Respostas curtas, só o essencial.', example: '“Feito: lembrete amanhã, 9h.”' },
  { id: 'balanced', title: 'Equilibrado', description: 'Responde e explica o necessário.', example: '“Pronto! Amanhã às 9h eu te lembro.”' },
  { id: 'detailed', title: 'Detalhado', description: 'Explica, compara e sugere o próximo passo.', example: '“Pronto! Amanhã às 9h eu te lembro. Quer que eu avise também na véspera?”' },
  { id: 'custom', title: 'Personalizado', description: 'Você escreve como o Glife deve responder.', example: '' },
];

export interface AiMemory extends BaseEntity {
  text: string;
  source: 'chat' | 'manual';
}

export interface AiPreferencesRow extends BaseEntity {
  memory_enabled: boolean;
  style: AiStyle;
  custom_style: string;
  context: string;
}

export interface AiPreferences {
  memoryEnabled: boolean;
  style: AiStyle;
  customStyle: string;
  context: string;
}

export const DEFAULT_PREFERENCES: AiPreferences = { memoryEnabled: true, style: 'balanced', customStyle: '', context: '' };

export type AiMemoryRows = { ai_memories: AiMemory; ai_preferences: AiPreferencesRow };
export const AI_MEMORY_TABLES = ['ai_memories', 'ai_preferences'] as const;

const memoryFields = z.object({ text: z.string().trim().min(1).max(MEMORY_MAX), source: z.enum(['chat', 'manual']) });
const preferenceFields = z.object({
  memory_enabled: z.boolean(),
  style: z.enum(AI_STYLE_IDS),
  custom_style: z.string().max(CUSTOM_STYLE_MAX),
  context: z.string().max(CONTEXT_MAX),
});

export interface AiMemoryRepository {
  /** Do mais novo ao mais antigo. */
  list(): Promise<AiMemory[]>;
  add(text: string, source: AiMemory['source']): Promise<AiMemory>;
  forget(id: string): Promise<void>;
  /** Esquece todas e devolve os ids (para o "Desfazer"). */
  forgetAll(): Promise<string[]>;
  restore(ids: readonly string[]): Promise<void>;
  watch(listener: Listener<AiMemory[]>, onError?: ErrorListener): Unsubscribe;
}

export interface AiPreferencesRepository {
  get(): Promise<AiPreferences>;
  update(patch: Partial<AiPreferences>): Promise<AiPreferences>;
  watch(listener: Listener<AiPreferences>, onError?: ErrorListener): Unsubscribe;
}

const newest = (a: AiMemory, b: AiMemory) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0);

const watchWith = <T>(store: RowStore<AiMemoryRows>, read: () => Promise<T>, listener: Listener<T>, onError?: ErrorListener) =>
  store.watch(
    () => void read().then(listener, (e) => onError?.(repositoryErrorOf(e))),
    (e) => onError?.(repositoryErrorOf(e)),
  );

export function createAiMemoryRepository(store: RowStore<AiMemoryRows>, userId: string, clock?: () => Date): AiMemoryRepository {
  const list = async () => (await store.listAlive('ai_memories')).sort(newest);
  return {
    list,
    add: (text, source) =>
      guardRules(async () => {
        const memory = createEntity(memoryFields, {}, { text, source }, userId, clock) as AiMemory;
        if ((await store.listAlive('ai_memories')).length >= MEMORY_LIMIT) throw new RangeError('Memória cheia');
        await store.put('ai_memories', memory);
        return memory;
      }),
    forget: (id) =>
      guardRules(async () => {
        const m = await store.get('ai_memories', id);
        if (m && m.deleted_at === null) await store.put('ai_memories', softDelete(m, clock));
      }),
    forgetAll: () =>
      guardRules(() =>
        store.transaction(async (tx) => {
          const alive = await tx.listAlive('ai_memories');
          for (const m of alive) await tx.put('ai_memories', softDelete(m, clock));
          return alive.map((m) => m.id);
        }),
      ),
    restore: (ids) =>
      guardRules(() =>
        store.transaction(async (tx) => {
          for (const id of ids) {
            const m = await tx.get('ai_memories', id);
            if (m && m.deleted_at !== null) await tx.put('ai_memories', restoreEntity(m, clock));
          }
        }),
      ),
    watch: (listener, onError) => watchWith(store, list, listener, onError),
  };
}

const toPreferences = (r: AiPreferencesRow | null): AiPreferences =>
  r && r.deleted_at === null ? { memoryEnabled: !!r.memory_enabled, style: r.style, customStyle: r.custom_style, context: r.context } : { ...DEFAULT_PREFERENCES };

/** Uma linha por usuário, com id = user_id: dois aparelhos gravam a mesma linha (vence a última gravação). */
export function createAiPreferencesRepository(store: RowStore<AiMemoryRows>, userId: string, clock?: () => Date): AiPreferencesRepository {
  const get = async () => toPreferences(await store.get('ai_preferences', userId));
  // uma gravação por vez, lendo e gravando na mesma transação: duas mudanças juntas (os dois textos ao sair da tela)
  // não sobrescrevem uma à outra com o valor velho
  let queue: Promise<unknown> = Promise.resolve();
  const write = (patch: Partial<AiPreferences>) =>
    guardRules(() =>
      store.transaction(async (tx) => {
        const current = await tx.get('ai_preferences', userId);
        const next = { ...toPreferences(current), ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) } as AiPreferences;
        const fields = parseOrThrow(preferenceFields, { memory_enabled: next.memoryEnabled, style: next.style, custom_style: next.customStyle, context: next.context });
        const now = nowIso(clock);
        const row: AiPreferencesRow = current
          ? stampUpdate({ ...current, deleted_at: null }, fields, clock)
          : { ...fields, id: userId, user_id: userId, created_at: now, updated_at: now, deleted_at: null };
        await tx.put('ai_preferences', row);
        return toPreferences(row);
      }),
    );
  return {
    get,
    update: (patch) => {
      const run = queue.then(() => write(patch));
      queue = run.catch(() => undefined);
      return run;
    },
    watch: (listener, onError) => watchWith(store, get, listener, onError),
  };
}
