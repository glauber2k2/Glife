import type { PGlite, Transaction } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness';

let db: PGlite;

const CONN_A = '00000000-0000-4000-8000-00000000c0a1';
const ACC_A = '00000000-0000-4000-8000-00000000acc1';
const ACC_B = '00000000-0000-4000-8000-00000000acc2';
const CAT_A = '00000000-0000-4000-8000-00000000ca71';
const IMP_A = '00000000-0000-4000-8000-00000000f0a1';

beforeAll(async () => {
  db = await createDatabase();
  await db.query(`insert into public.accounts (id, user_id, name, kind) values ($1, $2, 'Nubank', 'checking'), ($3, $4, 'Itaú', 'checking')`, [ACC_A, USER_A, ACC_B, USER_B]);
  await db.query(`insert into public.categories (id, user_id, name, kind, color, icon) values ($1, $2, 'Mercado', 'expense', 'sage', 'shopping-cart')`, [CAT_A, USER_A]);
  await db.query(`insert into public.bank_connections (id, user_id, item_id, bank_name, import_from) values ($1, $2, 'item-a', 'Nubank', '2026-11-28')`, [CONN_A, USER_A]);
  await db.query(`insert into public.bank_account_links (user_id, connection_id, provider_account_id, kind, name, number_hint, account_id) values ($1, $2, 'acc-1', 'checking', 'Conta', '1234', $3)`, [USER_A, CONN_A, ACC_A]);
  await db.query(
    `insert into public.bank_imports (id, user_id, connection_id, provider_tx_id, date, amount_cents, direction, description_raw, merchant_key)
     values ($1, $2, $3, 'tx-base', '2026-11-28', 4390, 'debit', 'PAG*JOSE', 'PAG*JOSE')`,
    [IMP_A, USER_A, CONN_A],
  );
}, 60_000);

/** Papel das Edge Functions (service_role). A transação é desfeita. */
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
  it('A lê conexão, conta ligada e a fila; a importação nasce pendente e sem trava de pagamento sozinho', async () => {
    const rows = await asUser(db, USER_A, (tx) =>
      tx.query<{ status: string; auto_skip: boolean; links: number }>(
        `select i.status, i.auto_skip, (select count(*)::int from public.bank_account_links) as links from public.bank_imports i where i.id = $1`,
        [IMP_A],
      ),
    );
    expect(rows.rows).toEqual([{ status: 'pending', auto_skip: false, links: 1 }]);
  });

  it('A cria e atualiza a própria regra de categoria', async () => {
    const n = await asUser(db, USER_A, async (tx) => {
      await tx.query(`insert into public.merchant_rules (merchant_key, category_id, description) values ('PAG*JOSE', $1, 'Padaria do José')`, [CAT_A]);
      return (await tx.query<{ c: number }>('select count(*)::int as c from public.merchant_rules')).rows[0]!.c;
    });
    expect(n).toBe(1);
  });

  it('B não enxerga nada de A', async () => {
    const seen = await asUser(db, USER_B, (tx) => tx.query('select * from public.bank_connections'));
    expect(seen.rows).toEqual([]);
  });

  it('aal1 não lê', async () => {
    const seen = await asUser(db, USER_A, (tx) => tx.query('select * from public.bank_imports'), 'aal1');
    expect(seen.rows).toEqual([]);
  });

  it('valor zero, sentido desconhecido e parcela incompleta são recusados', async () => {
    await expect(asService((tx) => insertImport(tx, 'z', 0))).rejects.toThrow();
    await expect(asService((tx) => insertImport(tx, 'd', 100, 'x'))).rejects.toThrow();
    await expect(asService((tx) => insertImport(tx, 'p', 100, 'debit', 2, null))).rejects.toThrow();
    await expect(asService((tx) => insertImport(tx, 'q', 100, 'debit', 3, 2))).rejects.toThrow();
  });

  it('a mesma movimentação não duplica; on conflict do nothing ignora', async () => {
    await expect(asService(async (tx) => { await insertImport(tx, 'dup'); await insertImport(tx, 'dup'); })).rejects.toThrow();
    const n = await asService(async (tx) => {
      const q = `${importSql} on conflict (user_id, provider_tx_id) do nothing`;
      await tx.query(q, [USER_A, CONN_A, 'svc', 100, 'debit', null, null]);
      await tx.query(q, [USER_A, CONN_A, 'svc', 100, 'debit', null, null]);
      return (await tx.query<{ c: number }>(`select count(*)::int as c from public.bank_imports where provider_tx_id = 'svc'`)).rows[0]!.c;
    });
    expect(n).toBe(1);
  });

  it('conta ligada não aponta para conta de outro usuário', async () => {
    await expect(asService((tx) =>
      tx.query(`insert into public.bank_account_links (user_id, connection_id, provider_account_id, kind, name, account_id) values ($1, $2, 'acc-x', 'checking', 'X', $3)`, [USER_A, CONN_A, ACC_B]),
    )).rejects.toThrow();
  });

  it('itemId repetido entre conexões vivas do mesmo usuário e status desconhecido são recusados', async () => {
    await expect(asService((tx) => tx.query(`insert into public.bank_connections (user_id, item_id, bank_name, import_from) values ($1, 'item-a', 'Nubank', '2026-11-28')`, [USER_A]))).rejects.toThrow();
    await expect(asService((tx) => tx.query(`insert into public.bank_connections (user_id, item_id, bank_name, import_from, status) values ($1, 'item-z', 'N', '2026-11-28', 'x')`, [USER_A]))).rejects.toThrow();
  });
});

describe('Open Finance: só o servidor cria conexões e a fila', () => {
  it('o app não cria conexão, conta ligada nem importação (nem para si mesmo)', async () => {
    await expect(asUser(db, USER_B, (tx) => tx.query(`insert into public.bank_connections (item_id, bank_name, import_from) values ('item-a', 'X', '2026-11-28')`))).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => tx.query(`insert into public.bank_account_links (connection_id, provider_account_id, kind, name) values ($1, 'acc-9', 'checking', 'X')`, [CONN_A]))).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => insertImport(tx, 'pelo-app'))).rejects.toThrow();
  });

  it('o app só muda o estado da importação, nunca valor ou data', async () => {
    const ok = await asUser(db, USER_A, async (tx) => {
      await tx.query(`update public.bank_imports set status = 'launched', transaction_id = $2, resolved_at = now(), auto_skip = true, updated_at = now() where id = $1`, [IMP_A, CAT_A]);
      return (await tx.query<{ status: string }>('select status from public.bank_imports where id = $1', [IMP_A])).rows[0]!.status;
    });
    expect(ok).toBe('launched');
    await expect(asUser(db, USER_A, (tx) => tx.query(`update public.bank_imports set amount_cents = 1 where id = $1`, [IMP_A]))).rejects.toThrow();
  });

  it('o app desconecta (status) mas não troca o itemId', async () => {
    const st = await asUser(db, USER_A, async (tx) => {
      await tx.query(`update public.bank_connections set status = 'disconnected', updated_at = now() where id = $1`, [CONN_A]);
      return (await tx.query<{ status: string }>('select status from public.bank_connections where id = $1', [CONN_A])).rows[0]!.status;
    });
    expect(st).toBe('disconnected');
    await expect(asUser(db, USER_A, (tx) => tx.query(`update public.bank_connections set item_id = 'outro' where id = $1`, [CONN_A]))).rejects.toThrow();
  });

  it('o servidor segue gravando', async () => {
    const n = await asService(async (tx) => {
      await insertImport(tx, 'pelo-servidor');
      return (await tx.query<{ c: number }>(`select count(*)::int as c from public.bank_imports where provider_tx_id = 'pelo-servidor'`)).rows[0]!.c;
    });
    expect(n).toBe(1);
  });
});
