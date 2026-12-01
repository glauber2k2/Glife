import type { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { MIGRATIONS_DIR, USER_A, USER_B, asUser, createDatabase } from './harness';

const MIGRATION = '20261206000001_reserves.sql';
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase({ before: MIGRATION });
  await db.query(
    "insert into public.accounts (user_id, name, kind) values ($1, 'Poupança antiga', 'savings')",
    [USER_A],
  );
  await db.exec(readFileSync(join(MIGRATIONS_DIR, MIGRATION), 'utf8'));
}, 60_000);

afterAll(() => db?.close());

describe('metadados de caixinha no banco', () => {
  it('preserva poupança antiga com os padrões e aceita caixinha com taxa opcional', async () => {
    const rows = await asUser(db, USER_A, async (tx) => {
      await tx.query("insert into public.accounts (name, kind, is_reserve) values ('Caixinha', 'savings', true)");
      return (await tx.query('select is_reserve, annual_rate_bps::int from public.accounts order by is_reserve')).rows;
    });
    expect(rows).toEqual([{ is_reserve: false, annual_rate_bps: 0 }, { is_reserve: true, annual_rate_bps: 0 }]);
  });

  it.each([
    ['checking', true, 0],
    ['savings', false, 1200],
    ['savings', true, -1],
    ['savings', true, 9_007_199_254_740_992],
  ])('rejeita combinação inválida %s %s %s', async (kind, reserve, rate) => {
    await expect(asUser(db, USER_A, (tx) => tx.query(
      "insert into public.accounts (name, kind, is_reserve, annual_rate_bps) values ('X', $1, $2, $3)",
      [kind, reserve, rate],
    ))).rejects.toMatchObject({ code: '23514' });
  });

  it('conserva isolamento e MFA para campos de caixinhas', async () => {
    await db.query(
      "insert into public.accounts (user_id, name, kind, is_reserve, annual_rate_bps) values ($1, 'Caixinha privada', 'savings', true, 1200)",
      [USER_A],
    );
    const read = async (tx: { query: PGlite['query'] }) =>
      (await tx.query('select annual_rate_bps::int from public.accounts where is_reserve')).rows;
    await expect(asUser(db, USER_A, read)).resolves.toEqual([{ annual_rate_bps: 1200 }]);
    await expect(asUser(db, USER_B, read)).resolves.toEqual([]);
    await expect(asUser(db, USER_A, read, 'aal1')).resolves.toEqual([]);
  });
});
