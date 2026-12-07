// RowStore da agenda sobre o PostgREST, sempre com o token do próprio usuário (o RLS vale; nada de service_role).
// O PostgREST não tem transação: `transaction(fn)` só executa `fn`. Cada operação da agenda lê e grava UMA linha,
// então não há gravação pela metade; uma edição simultânea no app vale a última (como entre dois aparelhos).
import type { AgendaRows } from '@glife/domain/agenda';
import { RepositoryError, type RowStore, type RowStoreTx } from '@glife/domain/core';
import type { SupabaseClient } from '@supabase/supabase-js';

type Table = keyof AgendaRows & string;
const TABLES: readonly string[] = ['events', 'reminders'];
/** Listas guardadas como texto JSON no Postgres (mesmo formato do SQLite do app). */
const JSON_COLUMNS = new Set(['skipped_dates', 'times', 'done_slots']);
const TIMESTAMPS = new Set(['created_at', 'updated_at', 'deleted_at']);
/** Lembretes de antes da 0.9 podem vir sem o modo: são de uma vez só. */
const DEFAULTS: Record<string, unknown> = { time_mode: 'once' };

const table = (t: string): Table => {
  if (!TABLES.includes(t)) throw new RepositoryError('validation');
  return t as Table;
};

function parseList(v: unknown): unknown[] {
  if (Array.isArray(v)) return v;
  if (typeof v !== 'string' || !v) return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function decode<T>(raw: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (JSON_COLUMNS.has(k)) out[k] = parseList(v);
    else if (TIMESTAMPS.has(k) && typeof v === 'string') out[k] = new Date(v).toISOString();
    else out[k] = v ?? DEFAULTS[k] ?? null;
  }
  return out as T;
}

/** Linha do domínio → colunas do Postgres (listas viram texto JSON). Exportada para o teste contra as tabelas reais. */
export function encodeAgendaRow(row: object): Record<string, unknown> {
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, JSON_COLUMNS.has(k) ? JSON.stringify(v ?? []) : v]));
}

async function query<T>(fn: () => PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  let res: { data: T; error: unknown };
  try {
    res = await fn();
  } catch (e) {
    if (e instanceof RepositoryError) throw e;
    throw new RepositoryError('unavailable', { cause: e });
  }
  if (res.error) throw new RepositoryError('unavailable', { cause: res.error });
  return res.data;
}

export function createPostgrestRowStore(db: SupabaseClient, userId: string): RowStore<AgendaRows> {
  const tx: RowStoreTx<AgendaRows> = {
    async get(t, id) {
      const name = table(t);
      const raw = await query(() => db.from(name).select('*').eq('id', id).eq('user_id', userId).maybeSingle());
      return raw ? decode(raw as Record<string, unknown>) : null;
    },
    async listAlive(t) {
      const name = table(t);
      const rows = await query(() => db.from(name).select('*').eq('user_id', userId).is('deleted_at', null));
      return ((rows ?? []) as Record<string, unknown>[]).map((r) => decode(r));
    },
    async listAliveBy(t, column, value) {
      const name = table(t);
      const rows = await query(() => db.from(name).select('*').eq('user_id', userId).is('deleted_at', null).eq(column as string, value));
      return ((rows ?? []) as Record<string, unknown>[]).map((r) => decode(r));
    },
    async put(t, row) {
      const name = table(t);
      await query(() => db.from(name).upsert(encodeAgendaRow(row), { onConflict: 'id' }));
    },
  };
  return {
    ...tx,
    transaction: (fn) => fn(tx),
    watch() {
      throw new RepositoryError('unavailable');
    },
  };
}
