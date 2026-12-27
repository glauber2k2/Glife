// RowStore (agenda, notas, dieta) sobre o PostgREST, sempre com o token do próprio usuário (o RLS vale; nada de service_role).
// O PostgREST não tem transação: `transaction(fn)` só executa `fn`. Cada operação da agenda lê e grava UMA linha,
// então não há gravação pela metade; uma edição simultânea no app vale a última (como entre dois aparelhos).
import type { AgendaRows } from '@glife/domain/agenda';
import { RepositoryError, type RowMap, type RowStore, type RowStoreTx } from '@glife/domain/core';
import { NOTES_TABLES, type Note, type NotesRows } from '@glife/domain/notes';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { NoteHead, NotesMcpStore } from './notesTools.ts';

const AGENDA_TABLE_NAMES: readonly string[] = ['events', 'reminders'];
/** Listas guardadas como texto JSON no Postgres (mesmo formato do SQLite do app). */
const JSON_COLUMNS = new Set(['skipped_dates', 'times', 'done_slots']);
const TIMESTAMPS = new Set(['created_at', 'updated_at', 'deleted_at']);
/** Lembretes de antes da 0.9 podem vir sem o modo: são de uma vez só. */
const DEFAULTS: Record<string, unknown> = { time_mode: 'once' };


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

export function decode<T>(raw: Record<string, unknown>): T {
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

export async function query<T>(fn: () => PromiseLike<{ data: T; error: unknown }>): Promise<T> {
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

const PAGE = 1000;

/** Todas as linhas, de página em página (o PostgREST corta em 1000 sem avisar). `build` monta uma consulta nova por página. */
export async function queryAll(build: () => { order(column: string): { range(from: number, to: number): PromiseLike<{ data: unknown; error: unknown }> } }): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  for (;;) {
    const page = ((await query(() => build().order('id').range(out.length, out.length + PAGE - 1))) ?? []) as Record<string, unknown>[];
    out.push(...page);
    if (page.length < PAGE) return out;
  }
}

/** Agenda (eventos e lembretes). */
export function createPostgrestRowStore(db: SupabaseClient, userId: string): RowStore<AgendaRows> {
  return createPostgrestRowStoreFor<AgendaRows>(db, userId, AGENDA_TABLE_NAMES);
}

/** Só as tabelas listadas; qualquer outra é `validation` (nada de acesso a tabela não prevista). */
export function createPostgrestRowStoreFor<R extends RowMap>(db: SupabaseClient, userId: string, tables: readonly string[]): RowStore<R> {
  const table = (t: string): string => {
    if (!tables.includes(t)) throw new RepositoryError('validation');
    return t;
  };
  const tx: RowStoreTx<R> = {
    async get(t, id) {
      const name = table(t);
      const raw = await query(() => db.from(name).select('*').eq('id', id).eq('user_id', userId).maybeSingle());
      return raw ? decode(raw as Record<string, unknown>) : null;
    },
    async listAlive(t) {
      const name = table(t);
      const rows = await queryAll(() => db.from(name).select('*').eq('user_id', userId).is('deleted_at', null));
      return rows.map((r) => decode(r));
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

const NOTE_HEAD_COLUMNS = 'id, title, folder_id, pinned, updated_at';

/** Notas e pastas, com as leituras leves do MCP (busca e lista sem puxar o texto de todas as notas). */
export function createPostgrestNotesStore(db: SupabaseClient, userId: string): NotesMcpStore {
  const rows = createPostgrestRowStoreFor<NotesRows>(db, userId, NOTES_TABLES);
  const notes = (raw: unknown) => ((raw ?? []) as Record<string, unknown>[]).map((r) => decode<Note>(r));
  const alive = (columns = '*') => db.from('notes').select(columns).eq('user_id', userId).is('deleted_at', null);
  return {
    ...rows,
    async noteHeads() {
      return ((await query(() => alive(NOTE_HEAD_COLUMNS))) ?? []) as unknown as NoteHead[];
    },
    async notesMatching(pattern) {
      // Duas consultas com `.ilike` (valor vai como parâmetro); nada de montar `or=(…)` com texto do usuário.
      const [byTitle, byBody] = await Promise.all([query(() => alive().ilike('title', pattern)), query(() => alive().ilike('body_md', pattern))]);
      return [...new Map([...notes(byTitle), ...notes(byBody)].map((n) => [n.id, n])).values()];
    },
    async notesByIds(ids) {
      if (!ids.length) return [];
      return notes(await query(() => alive().in('id', [...ids])));
    },
    async notesInFolder(folderId) {
      return notes(await query(() => db.from('notes').select('*').eq('user_id', userId).eq('folder_id', folderId)));
    },
  };
}
