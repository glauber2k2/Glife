import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness';

// Plano B do MCP: o token OAuth do conector vem aal1 (Etapa 0). Só as tabelas liberadas aceitam aal1 (matriz em mcpPutRows.test.ts), e só quando o
// `client_id` está em `private.trusted_oauth_clients`. Tudo o mais continua exigindo aal2.
const TRUSTED = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
const OTHER = '11111111-1111-4111-8111-111111111111';

let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
  await db.query('insert into private.trusted_oauth_clients (client_id) values ($1)', [TRUSTED]);
  for (const [u, t] of [
    [USER_A, 'Evento de A'],
    [USER_B, 'Evento de B'],
  ])
    await db.query(`insert into public.events (user_id, title, start_date, end_date) values ($1, $2, '2026-12-02', '2026-12-02')`, [u, t]);
  await db.query(`insert into public.reminders (user_id, title, start_date, time) values ($1, 'Remédio', '2026-12-02', '08:00')`, [USER_A]);
  await db.query(`insert into public.notes (user_id, title) values ($1, 'Nota de A')`, [USER_A]);
});

const count = (table: string, aal: 'aal1' | 'aal2', extra: Record<string, unknown> = {}) =>
  asUser(db, USER_A, async (tx) => (await tx.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0]!.n, aal, extra);

const insertEvent = (aal: 'aal1' | 'aal2', extra: Record<string, unknown> = {}) =>
  asUser(db, USER_A, (tx) => tx.query(`insert into public.events (title, start_date, end_date) values ('Novo', '2026-12-03', '2026-12-03')`), aal, extra);

describe('política "MFA ou cliente MCP confiável"', () => {
  it('aal1 sem client_id: não lê nem grava eventos e lembretes', async () => {
    expect(await count('events', 'aal1')).toBe(0);
    expect(await count('reminders', 'aal1')).toBe(0);
    await expect(insertEvent('aal1')).rejects.toThrow();
  });

  it('aal1 com client_id desconhecido: bloqueado', async () => {
    expect(await count('events', 'aal1', { client_id: OTHER })).toBe(0);
    await expect(insertEvent('aal1', { client_id: OTHER })).rejects.toThrow();
  });

  it('aal1 com o cliente confiável: lê e grava só as linhas do dono', async () => {
    expect(await count('events', 'aal1', { client_id: TRUSTED })).toBe(1);
    expect(await count('reminders', 'aal1', { client_id: TRUSTED })).toBe(1);
    await expect(insertEvent('aal1', { client_id: TRUSTED })).resolves.toBeDefined();
    const titles = await asUser(db, USER_A, async (tx) => (await tx.query<{ title: string }>('select title from public.events')).rows.map((r) => r.title), 'aal1', { client_id: TRUSTED });
    expect(titles).toEqual(['Evento de A']);
  });

  it('aal1 com o cliente confiável continua bloqueado no que não foi liberado', async () => {
    expect(await count('bank_connections', 'aal1', { client_id: TRUSTED })).toBe(0);
    expect(await count('ai_memories', 'aal1', { client_id: TRUSTED })).toBe(0);
  });

  it('aal2 (app) segue funcionando sem client_id', async () => {
    expect(await count('events', 'aal2')).toBe(1);
    expect(await count('notes', 'aal2')).toBe(1);
  });

  it('a lista de clientes confiáveis não é legível pelo usuário', async () => {
    await expect(asUser(db, USER_A, (tx) => tx.query('select * from private.trusted_oauth_clients'))).rejects.toThrow();
  });
});
