import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { completeReminder, newEvent, newReminder } from '../../packages/domain/src/agenda/index.ts';
import { encodeAgendaRow } from '../functions/mcp/rowStore.ts';
import { USER_A, USER_B, asUser, createDatabase } from './harness';

vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));
vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));

// As linhas que a função `mcp` grava pelo PostgREST (upsert por id) precisam caber nas tabelas reais, com as
// checagens de formato dos lembretes de vários horários, como o cliente OAuth confiável (aal1).
const TRUSTED = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  await db.query('insert into private.trusted_oauth_clients (client_id) values ($1)', [TRUSTED]);
});

/** Mesmo efeito do `upsert(..., { onConflict: 'id' })` do PostgREST. */
async function upsert(table: 'events' | 'reminders', row: Record<string, unknown>, user = USER_A) {
  const enc = encodeAgendaRow(row);
  const cols = Object.keys(enc);
  const sql = `insert into public.${table} (${cols.join(', ')})
    select ${cols.join(', ')} from jsonb_populate_record(null::public.${table}, $1::jsonb)
    on conflict (id) do update set ${cols.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ')}`;
  return asUser(db, user, (tx) => tx.query(sql, [JSON.stringify(enc)]), 'aal1', { client_id: TRUSTED });
}

describe('linhas da agenda gravadas pelo MCP no Postgres', () => {
  it('evento com hora e aviso', async () => {
    const e = newEvent({ title: 'Dentista', start_date: '2026-12-03', start_time: '14:00', remind_before: 30 }, USER_A);
    await expect(upsert('events', e as never)).resolves.toBeDefined();
  });

  it('lembrete de uma vez, concluído', async () => {
    const r = completeReminder(newReminder({ title: 'Remédio', start_date: '2026-12-03', time: '08:00' }, USER_A), '2026-12-03');
    await expect(upsert('reminders', r as never)).resolves.toBeDefined();
  });

  it('lembrete com lista de horários (listas em texto JSON)', async () => {
    const r = newReminder({ title: 'Água', start_date: '2026-12-03', time: '08:00', time_mode: 'list', times: ['08:00', '12:00', '18:00'] }, USER_A);
    await expect(upsert('reminders', r as never)).resolves.toBeDefined();
  });

  it('atualizar linha de outro usuário pelo id: não muda nada', async () => {
    const e = newEvent({ title: 'De B', start_date: '2026-12-03' }, USER_B);
    await db.query(
      `insert into public.events select * from jsonb_populate_record(null::public.events, $1::jsonb)`,
      [JSON.stringify(encodeAgendaRow(e as never))],
    );
    await expect(upsert('events', { ...e, user_id: USER_A, title: 'Sequestrado' } as never)).rejects.toThrow();
    const { rows } = await db.query<{ title: string; user_id: string }>('select title, user_id from public.events where id = $1', [e.id]);
    expect(rows[0]).toEqual({ title: 'De B', user_id: USER_B });
  });
});
