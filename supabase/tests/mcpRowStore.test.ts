import { describe, expect, it, vi } from 'vitest';

import { createPostgrestNotesStore, createPostgrestRowStore } from '../functions/mcp/rowStore.ts';

vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));
vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));

const USER = '00000000-0000-4000-8000-00000000000a';

type Call = { table: string; op: string; args: unknown[] };

/** Cliente supabase falso: grava a cadeia de chamadas e responde com `rows` (ou `error`). */
function fakeDb(rows: Record<string, unknown>[] = [], error: unknown = null) {
  const calls: Call[] = [];
  const from = (table: string) => {
    const q = {
      select: (...args: unknown[]) => (calls.push({ table, op: 'select', args }), q),
      eq: (...args: unknown[]) => (calls.push({ table, op: 'eq', args }), q),
      is: (...args: unknown[]) => (calls.push({ table, op: 'is', args }), q),
      in: (...args: unknown[]) => (calls.push({ table, op: 'in', args }), q),
      order: () => q,
      range: () => q,
      or: (...args: unknown[]) => (calls.push({ table, op: 'or', args }), q),
      ilike: (...args: unknown[]) => (calls.push({ table, op: 'ilike', args }), q),
      upsert: (...args: unknown[]) => (calls.push({ table, op: 'upsert', args }), Promise.resolve({ data: null, error })),
      maybeSingle: () => Promise.resolve({ data: error ? null : (rows[0] ?? null), error }),
      then: (ok: (v: unknown) => unknown, fail?: (e: unknown) => unknown) => Promise.resolve({ data: error ? null : rows, error }).then(ok, fail),
    };
    return q;
  };
  return { db: { from } as never, calls };
}

const row = {
  id: '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f',
  user_id: USER,
  title: 'Remédio',
  notes: '',
  start_date: '2026-12-02',
  time: '08:00',
  time_mode: null,
  times: '["08:00","20:00"]',
  every_minutes: null,
  end_time: null,
  done_slots: '[]',
  frequency: 'none',
  interval_count: 1,
  weekdays: 0,
  until: null,
  skipped_dates: '',
  done_at: null,
  created_at: '2026-12-02T10:00:00+00:00',
  updated_at: '2026-12-02T10:00:00.5+00:00',
  deleted_at: null,
};

describe('RowStore sobre o PostgREST', () => {
  it('get filtra por id e dono', async () => {
    const { db, calls } = fakeDb([row]);
    await createPostgrestRowStore(db, USER).get('reminders', row.id);
    expect(calls.filter((c) => c.op === 'eq').map((c) => c.args)).toEqual([
      ['id', row.id],
      ['user_id', USER],
    ]);
  });

  it('listAlive filtra dono e não excluídos', async () => {
    const { db, calls } = fakeDb([row]);
    await createPostgrestRowStore(db, USER).listAlive('reminders');
    expect(calls.some((c) => c.op === 'eq' && c.args[0] === 'user_id' && c.args[1] === USER)).toBe(true);
    expect(calls.some((c) => c.op === 'is' && c.args[0] === 'deleted_at' && c.args[1] === null)).toBe(true);
  });

  it('lê listas JSON, modo padrão e datas ISO', async () => {
    const { db } = fakeDb([row]);
    const r = (await createPostgrestRowStore(db, USER).get('reminders', row.id)) as unknown as Record<string, unknown>;
    expect(r.times).toEqual(['08:00', '20:00']);
    expect(r.skipped_dates).toEqual([]);
    expect(r.time_mode).toBe('once');
    expect(r.created_at).toBe('2026-12-02T10:00:00.000Z');
    expect(r.updated_at).toBe('2026-12-02T10:00:00.500Z');
  });

  it('grava listas como texto JSON', async () => {
    const { db, calls } = fakeDb();
    const store = createPostgrestRowStore(db, USER);
    await store.put('reminders', { ...row, times: ['08:00'], done_slots: [], skipped_dates: [] } as never);
    const up = calls.find((c) => c.op === 'upsert')!;
    expect((up.args[0] as Record<string, unknown>).times).toBe('["08:00"]');
    expect((up.args[0] as Record<string, unknown>).skipped_dates).toBe('[]');
  });

  it('erro do PostgREST vira RepositoryError unavailable', async () => {
    const { db } = fakeDb([], { message: 'boom' });
    await expect(createPostgrestRowStore(db, USER).listAlive('events')).rejects.toMatchObject({ name: 'RepositoryError', code: 'unavailable' });
  });

  it('tabela fora da agenda: recusa', async () => {
    const { db } = fakeDb();
    await expect(createPostgrestRowStore(db, USER).get('notes' as never, row.id)).rejects.toMatchObject({ code: 'validation' });
  });
});

describe('leituras de notas do MCP sobre o PostgREST', () => {
  const note = { id: row.id, user_id: USER, title: 'Café', body_md: 'x', folder_id: null, pinned: false, created_at: row.created_at, updated_at: row.updated_at, deleted_at: null };
  const ops = (calls: Call[]) => calls.map((c) => [c.op, ...c.args]);

  it('cabeçalhos: sem o texto, só vivas do dono', async () => {
    const { db, calls } = fakeDb([note]);
    await createPostgrestNotesStore(db, USER).noteHeads();
    expect(ops(calls)).toEqual([
      ['select', 'id, title, folder_id, pinned, updated_at'],
      ['eq', 'user_id', USER],
      ['is', 'deleted_at', null],
    ]);
  });

  it('busca: ILIKE no título e no texto em duas consultas (sem montar filtro em texto)', async () => {
    const { db, calls } = fakeDb([note]);
    const found = await createPostgrestNotesStore(db, USER).notesMatching('%c_f_%');
    expect(found).toHaveLength(1);
    expect(calls.filter((c) => c.op === 'ilike').map((c) => c.args)).toEqual([
      ['title', '%c_f_%'],
      ['body_md', '%c_f_%'],
    ]);
    expect(calls.some((c) => c.op === 'or')).toBe(false);
  });

  it('por ids e notas da pasta (inclusive na lixeira)', async () => {
    const { db, calls } = fakeDb([note]);
    const store = createPostgrestNotesStore(db, USER);
    expect(await store.notesByIds([])).toEqual([]);
    expect(calls).toEqual([]);
    await store.notesByIds([row.id]);
    expect(calls.some((c) => c.op === 'in' && c.args[0] === 'id')).toBe(true);
    calls.length = 0;
    await store.notesInFolder(row.id);
    expect(ops(calls)).toEqual([
      ['select', '*'],
      ['eq', 'user_id', USER],
      ['eq', 'folder_id', row.id],
    ]);
  });
});
