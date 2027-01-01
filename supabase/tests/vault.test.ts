import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase, type Aal } from './harness';

const id = (n: number, owner = 'a') => `50000000-0000-4000-8000-${owner.repeat(4)}${String(n).padStart(8, '0')}`;
const WRAPPED = 'A'.repeat(83) + '=';
const SEALED = 'QUJD'.repeat(100);
const KDF = JSON.stringify({ algo: 'scrypt', N: 131072, r: 8, p: 1, dkLen: 32, salt: 'KCkqKywtLi8wMTIzNDU2Nw==' });
let db: PGlite;

beforeAll(async () => {
  db = await createDatabase();
}, 60_000);

type Row = Record<string, unknown>;
const rows = async (sql: string, params: unknown[] = []) => (await db.query<Row>(sql, params)).rows;
const addVault = (n: number, user = USER_A, owner = 'a') =>
  db.query(`insert into public.vaults (id, user_id, format, kdf, wrapped_master, wrapped_recovery, recovery_created_at) values ($1, $2, 1, $3, $4, $4, now())`, [id(n, owner), user, KDF, WRAPPED]);
const addItem = (n: number, vault: string, user = USER_A, owner = 'a') => db.query('insert into public.vault_items (id, user_id, vault_id) values ($1, $2, $3)', [id(n, owner), user, vault]);
const addVersion = (n: number, item: string, sealed = SEALED, user = USER_A) =>
  db.query(`insert into public.vault_versions (id, user_id, item_id, sealed, created_at) values ($1, $2, $3, $4, '2026-12-31T12:00:00Z')`, [id(n), user, item, sealed]);

beforeEach(async () => {
  await db.exec('delete from public.vaults;');
  await addVault(1);
  await addItem(10, id(1));
  await addVersion(20, id(10));
});

describe('quem chega ao cofre', () => {
  const tables = ['vaults', 'vault_items', 'vault_versions'];
  const seen = (table: string, user: string, aal: Aal, extra = {}) => asUser(db, user, async (tx) => (await tx.query(`select id from public.${table}`)).rows.length, aal, extra);

  it.each(tables)('%s: só o dono, com segundo fator, pelo app', async (table) => {
    expect(await seen(table, USER_A, 'aal2')).toBe(1);
    expect(await seen(table, USER_A, 'aal1')).toBe(0);
    expect(await seen(table, USER_B, 'aal2')).toBe(0);
    // Conector do Claude: nem com cliente confiável e segundo fator.
    const client = '22222222-2222-4222-8222-222222222222';
    await db.query('insert into private.trusted_oauth_clients (client_id) values ($1) on conflict do nothing', [client]);
    for (const aal of ['aal1', 'aal2'] as const) expect(await seen(table, USER_A, aal, { client_id: client })).toBe(0);
  });

  it('sessão só com senha ou conector não grava', async () => {
    const insert = (aal: Aal, extra = {}) =>
      asUser(db, USER_A, (tx) => tx.query('insert into public.vault_versions (id, user_id, item_id, sealed) values ($1, $2, $3, $4)', [id(21), USER_A, id(10), SEALED]), aal, extra);
    await expect(insert('aal1')).rejects.toMatchObject({ code: '42501' });
    await expect(insert('aal2', { client_id: 'x' })).rejects.toMatchObject({ code: '42501' });
    await expect(insert('aal2')).resolves.toBeDefined();
  });

  it('não dá para pendurar item ou versão no cofre de outro usuário', async () => {
    await addVault(1, USER_B, 'b');
    await addItem(10, id(1, 'b'), USER_B, 'b');
    await expect(addItem(11, id(1, 'b'))).rejects.toMatchObject({ code: '23503' });
    await expect(addVersion(22, id(10, 'b'))).rejects.toMatchObject({ code: '23503' });
  });
});

describe('um cofre só', () => {
  it('o segundo é recusado', async () => {
    await expect(addVault(2)).rejects.toMatchObject({ code: '23505' });
  });

  it('o app não apaga o cofre, nem marcando como excluído', async () => {
    const left = await asUser(db, USER_A, async (tx) => {
      await tx.query('delete from public.vaults');
      return (await tx.query('select id from public.vaults')).rows.length;
    });
    expect(left).toBe(1);
    await expect(asUser(db, USER_A, (tx) => tx.query('update public.vaults set deleted_at = now()'))).rejects.toMatchObject({ code: '42501' });
  });

  it('trocar a senha-mestra ou o kit é permitido', async () => {
    const next = 'B'.repeat(83) + '=';
    await expect(asUser(db, USER_A, (tx) => tx.query('update public.vaults set wrapped_master = $1, kdf = $2', [next, KDF]))).resolves.toMatchObject({ affectedRows: 1 });
  });
});

describe('versões só acrescentam', () => {
  const upsert = (sealed: string, created = '2026-12-31T12:00:00Z', item = id(10), deleted: string | null = null) =>
    asUser(db, USER_A, async (tx) => {
      const before = (await tx.query<Row>('select xmin, * from public.vault_versions where id = $1', [id(20)])).rows[0]!;
      await tx.query(
        `insert into public.vault_versions (id, user_id, item_id, sealed, created_at, updated_at, deleted_at) values ($1, $2, $3, $4, $5, now(), $6)
         on conflict (id) do update set user_id = excluded.user_id, item_id = excluded.item_id, sealed = excluded.sealed, created_at = excluded.created_at, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at`,
        [id(20), USER_A, item, sealed, created, deleted],
      );
      const after = (await tx.query<Row>('select * from public.vault_versions where id = $1', [id(20)])).rows[0]!;
      return { before, after };
    });

  it('envio repetido e idêntico passa sem mudar nada', async () => {
    const { before, after } = await upsert(SEALED);
    expect(after.updated_at).toEqual(before.updated_at);
    expect(after.sealed).toBe(SEALED);
  });

  it('qualquer diferença é recusada', async () => {
    await addItem(11, id(1));
    for (const change of [upsert('QUJE'.repeat(100)), upsert(SEALED, '2026-12-31T13:00:00Z'), upsert(SEALED, undefined, id(11)), upsert(SEALED, undefined, undefined, '2026-12-31T13:00:00Z')]) {
      await expect(change).rejects.toMatchObject({ code: '42501' });
    }
  });

  it('a versão não se apaga sozinha; some com o item, que precisa estar na lixeira', async () => {
    const left = await asUser(db, USER_A, async (tx) => {
      const count = async () => (await tx.query('select id from public.vault_versions')).rows.length;
      await tx.query('delete from public.vault_versions');
      await tx.query('delete from public.vault_items');
      const alive = await count();
      await tx.query('update public.vault_items set deleted_at = now()');
      await tx.query('delete from public.vault_items');
      return [alive, await count()];
    });
    expect(left).toEqual([1, 0]);
  });

  it('recusa texto que não é base64, curto ou grande demais', async () => {
    for (const bad of ['senha aberta', 'QUJD', 'QUJD'.repeat(99) + 'QU', 'QUJD'.repeat(32_769)]) await expect(addVersion(23, id(10), bad)).rejects.toMatchObject({ code: '23514' });
    await expect(addVersion(23, id(10), 'QUJD'.repeat(32_768))).resolves.toBeDefined();
  });
});

it('as três tabelas vão para a sincronização', async () => {
  const published = await rows(`select tablename from pg_publication_tables where pubname = 'powersync' and tablename like 'vault%' order by 1`);
  expect(published.map((r) => r.tablename)).toEqual(['vault_items', 'vault_versions', 'vaults']);
});
