import type { PGlite, Transaction } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness';

let db: PGlite;

const CONN_A = '00000000-0000-4000-8000-00000000c0a1';
const ACC_A = '00000000-0000-4000-8000-00000000acc1';
const ACC_B = '00000000-0000-4000-8000-00000000acc2';
const CAT_A = '00000000-0000-4000-8000-00000000ca71';

beforeAll(async () => {
  db = await createDatabase();
  await db.query(`insert into public.accounts (id, user_id, name, kind) values ($1, $2, 'Nubank', 'checking'), ($3, $4, 'Itaú', 'checking')`, [ACC_A, USER_A, ACC_B, USER_B]);
  await db.query(`insert into public.categories (id, user_id, name, kind, color, icon) values ($1, $2, 'Mercado', 'expense', 'sage', 'shopping-cart')`, [CAT_A, USER_A]);
  await db.query(`insert into public.bank_connections (id, user_id, item_id, bank_name, import_from) values ($1, $2, 'item-a', 'Nubank', '2026-11-28')`, [CONN_A, USER_A]);
}, 60_000);

async function asService<T>(fn: (tx: Transaction) => Promise<T>): Promise<T> {
  let result!: T;
  let failure: unknown;
  await db
    .transaction(async (tx) => {
      await tx.exec('set local role service_role');
      try {
        result = await fn(tx);
      } catch (e) {
        failure = e;
      }
      await tx.rollback();
    })
    .catch(() => undefined);
  if (failure) throw failure;
  return result;
}

const importSql = `insert into public.bank_imports
  (user_id, connection_id, provider_tx_id, date, amount_cents, direction, description_raw, merchant_key, installment_index, installment_count)
  values ($1, $2, $3, '2026-11-28', $4, $5, 'PAG*JOSE', 'PAG*JOSE', $6, $7)`;
const insertImport = (tx: Transaction, txId: string, cents = 4390, direction = 'debit', idx: number | null = null, count: number | null = null) =>
  tx.query(importSql, [USER_A, CONN_A, txId, cents, direction, idx, count]);

describe('Open Finance no banco', () => {
  it('A grava e lê conexão, conta ligada, importação e regra', async () => {
    const rows = await asUser(db, USER_A, async (tx) => {
      await tx.query(`insert into public.bank_account_links (connection_id, provider_account_id, kind, name, number_hint, account_id) values ($1, 'acc-1', 'checking', 'Conta', '1234', $2)`, [CONN_A, ACC_A]);
      await insertImport(tx, 'tx-1');
      await tx.query(`insert into public.merchant_rules (merchant_key, category_id, description) values ('PAG*JOSE', $1, 'Padaria do José')`, [CAT_A]);
      const r = await tx.query<{ n: number }>(`select (select count(*) from public.bank_connections) + (select count(*) from public.bank_account_links)
        + (select count(*) from public.bank_imports) + (select count(*) from public.merchant_rules) as n`);
      return r.rows[0]!.n;
    });
    expect(Number(rows)).toBe(4);
  });

  it('importação nasce pendente', async () => {
    const st = await asUser(db, USER_A, async (tx) => {
      await insertImport(tx, 'tx-st');
      return (await tx.query<{ status: string }>(`select status from public.bank_imports where provider_tx_id = 'tx-st'`)).rows[0]!.status;
    });
    expect(st).toBe('pending');
  });

  it('B não enxerga nada de A', async () => {
    const seen = await asUser(db, USER_B, (tx) => tx.query('select * from public.bank_connections'));
    expect(seen.rows).toEqual([]);
  });

  it('aal1 não lê', async () => {
    const seen = await asUser(db, USER_A, (tx) => tx.query('select * from public.bank_connections'), 'aal1');
    expect(seen.rows).toEqual([]);
  });

  it('valor zero, sentido desconhecido e parcela incompleta são recusados', async () => {
    await expect(asUser(db, USER_A, (tx) => insertImport(tx, 'z', 0))).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => insertImport(tx, 'd', 100, 'x'))).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => insertImport(tx, 'p', 100, 'debit', 2, null))).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => insertImport(tx, 'q', 100, 'debit', 3, 2))).rejects.toThrow();
  });

  it('a mesma movimentação não duplica; on conflict do nothing ignora', async () => {
    await expect(asUser(db, USER_A, async (tx) => { await insertImport(tx, 'dup'); await insertImport(tx, 'dup'); })).rejects.toThrow();
    const n = await asService(async (tx) => {
      const q = `${importSql} on conflict (user_id, provider_tx_id) do nothing`;
      await tx.query(q, [USER_A, CONN_A, 'svc', 100, 'debit', null, null]);
      await tx.query(q, [USER_A, CONN_A, 'svc', 100, 'debit', null, null]);
      return (await tx.query<{ c: number }>(`select count(*) as c from public.bank_imports where provider_tx_id = 'svc'`)).rows[0]!.c;
    });
    expect(Number(n)).toBe(1);
  });

  it('conta ligada não aponta para conta de outro usuário', async () => {
    await expect(asUser(db, USER_A, (tx) =>
      tx.query(`insert into public.bank_account_links (connection_id, provider_account_id, kind, name, account_id) values ($1, 'acc-x', 'checking', 'X', $2)`, [CONN_A, ACC_B]),
    )).rejects.toThrow();
  });

  it('itemId repetido entre conexões vivas do mesmo usuário é recusado', async () => {
    await expect(asUser(db, USER_A, (tx) =>
      tx.query(`insert into public.bank_connections (item_id, bank_name, import_from) values ('item-a', 'Nubank', '2026-11-28')`),
    )).rejects.toThrow();
  });

  it('status de conexão desconhecido é recusado', async () => {
    await expect(asUser(db, USER_A, (tx) =>
      tx.query(`insert into public.bank_connections (item_id, bank_name, import_from, status) values ('item-z', 'N', '2026-11-28', 'x')`),
    )).rejects.toThrow();
  });
});
