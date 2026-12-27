import type { PGlite, Transaction as Tx } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { newInvestmentAsset, newInvestmentMovement, newShoppingItem, newShoppingList, newTransaction } from '../../packages/domain/src/finance/index.ts';
import { USER_A, USER_B, asUser, createDatabase } from './harness';

// `mcp_put_rows`: grava um lote do conector MCP numa transação só, com o token do usuário (RLS), e a matriz de acesso do
// cliente OAuth confiável (aal1) nas tabelas liberadas em 27/12/2026.
const TRUSTED = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
const OTHER = '11111111-1111-4111-8111-111111111111';
const ACC_A = '00000000-0000-4000-8000-0000000000a1';
const ACC_B = '00000000-0000-4000-8000-0000000000b1';
const CAT_A = '00000000-0000-4000-8000-0000000000a2';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const WRITABLE = [
  'transactions', 'investment_assets', 'investment_movements', 'shopping_lists', 'shopping_items',
  'meal_plans', 'meals', 'diet_goals', 'notes', 'note_folders',
];

let db: PGlite;

const seed: Record<string, [string, unknown[]]> = {
  transactions: [`(id, user_id, type, amount_cents, date, account_id) values ($1, $2, 'expense', 100, '2026-12-01', '${ACC_A}')`, []],
  investment_assets: [`(id, user_id, name, kind) values ($1, $2, 'CDB', 'fixed_income')`, []],
  investment_movements: [`(id, user_id, asset_id, kind, amount_cents, date) values ($1, $2, '${id(902)}', 'contribution', 100, '2026-12-01')`, []],
  shopping_lists: [`(id, user_id, name) values ($1, $2, 'Mercado')`, []],
  shopping_items: [`(id, user_id, list_id, name) values ($1, $2, '${id(904)}', 'Café')`, []],
  meal_plans: [`(id, user_id, name, time) values ($1, $2, 'Almoço', '12:00')`, []],
  meals: [`(id, user_id, date, time, description) values ($1, $2, '2026-12-01', '12:00', 'Arroz')`, []],
  diet_goals: [`(id, user_id, kcal_target) values ($1, $2, 2000)`, []],
  notes: [`(id, user_id, title) values ($1, $2, 'Nota')`, []],
  note_folders: [`(id, user_id, name) values ($1, $2, 'Pasta')`, []],
};

beforeAll(async () => {
  db = await createDatabase();
  await db.query('insert into private.trusted_oauth_clients (client_id) values ($1)', [TRUSTED]);
  for (const [acc, user] of [[ACC_A, USER_A], [ACC_B, USER_B]])
    await db.query(`insert into public.accounts (id, user_id, name, kind) values ($1, $2, 'Conta', 'checking')`, [acc, user]);
  await db.query(`insert into public.categories (id, user_id, name, kind, color, icon) values ($1, $2, 'Mercado', 'expense', 'sage', 'tag')`, [CAT_A, USER_A]);
  for (const [i, t] of WRITABLE.entries()) await db.query(`insert into public.${t} ${seed[t]![0]}`, [id(901 + i), USER_A]);
});

const asMcp = <T>(fn: (tx: Tx) => Promise<T>, user = USER_A) => asUser(db, user, fn, 'aal1', { client_id: TRUSTED });
const put = (tx: Tx, rows: unknown) => tx.query<{ n: number }>('select public.mcp_put_rows($1::jsonb) as n', [JSON.stringify(rows)]);
const txRow = (n: number, over: Record<string, unknown> = {}) => ({
  table: 'transactions',
  row: { id: id(n), user_id: USER_A, type: 'expense', status: 'confirmed', amount_cents: 500, date: '2026-12-02', account_id: ACC_A, description: 'Café', is_adjustment: false, ...over },
});

describe('mcp_put_rows', () => {
  it('insere e atualiza pelo id, na ordem', async () => {
    const rows = await asMcp(async (tx) => {
      expect((await put(tx, [txRow(1), txRow(2), txRow(1, { amount_cents: 700 })])).rows[0]!.n).toBe(3);
      return (await tx.query<{ amount_cents: number }>(`select amount_cents from public.transactions where id in ('${id(1)}', '${id(2)}') order by id`)).rows;
    });
    expect(rows.map((r) => Number(r.amount_cents))).toEqual([700, 500]);
  });

  it('as linhas do domínio cabem nas tabelas reais (criar e excluir)', async () => {
    const asset = { ...newInvestmentAsset({ name: 'HGLG', kind: 'reits', quote_symbol: 'HGLG11', maturity_date: null }, USER_A), last_price_e8: 15_000_000_000, last_price_at: '2026-12-02 13:07:00+00' };
    const list = newShoppingList({ name: 'Feira', category_id: CAT_A }, USER_A);
    const rows = [
      { table: 'transactions', row: newTransaction({ type: 'expense', amount_cents: 1234, date: '2026-12-02', account_id: ACC_A, category_id: CAT_A, invoice_month: '2026-12' }, USER_A) },
      { table: 'investment_assets', row: asset },
      { table: 'investment_movements', row: newInvestmentMovement({ asset_id: asset.id, kind: 'contribution', amount_cents: 15_000, quantity: 150_000_000, date: '2026-12-02' }, USER_A) },
      { table: 'investment_movements', row: newInvestmentMovement({ asset_id: asset.id, kind: 'income', amount_cents: 110, date: '2026-12-02', account_id: ACC_A }, USER_A) },
      { table: 'shopping_lists', row: list },
      { table: 'shopping_items', row: newShoppingItem({ list_id: list.id, name: 'Café', unit_price_cents: 1500 }, USER_A) },
    ];
    const gone = rows.map((r) => ({ ...r, row: { ...r.row, deleted_at: '2026-12-03T00:00:00.000Z' } }));
    const n = await asMcp(async (tx) => {
      await put(tx, rows);
      await put(tx, gone);
      return (await tx.query<{ n: number }>(`select count(*)::int as n from public.transactions where id = $1 and deleted_at is not null`, [rows[0]!.row.id])).rows[0]!.n;
    });
    expect(n).toBe(1);
  });

  it('uma linha inválida desfaz o lote inteiro', async () => {
    const left = await asMcp(async (tx) => {
      await tx.exec('savepoint s');
      await expect(put(tx, [txRow(3), txRow(4, { amount_cents: -1 })])).rejects.toThrow();
      await tx.exec('rollback to savepoint s');
      return (await tx.query(`select id from public.transactions where id = '${id(3)}'`)).rows;
    });
    expect(left).toEqual([]);
  });

  it.each([
    ['tabela fora da lista', [{ table: 'accounts', row: { id: ACC_A, user_id: USER_A, name: 'X', kind: 'cash' } }]],
    ['tabela inexistente', [{ table: 'x; drop table notes', row: { id: id(5) } }]],
    ['coluna desconhecida', [txRow(5, { inventada: 1 })]],
    ['sem id', [{ table: 'transactions', row: { user_id: USER_A } }]],
    ['não é lista', { table: 'transactions' }],
    ['linha em nome de outro dono', [txRow(5, { user_id: USER_B, account_id: ACC_B })]],
    ['conta de outro dono', [txRow(5, { account_id: ACC_B })]],
  ])('recusa: %s', async (_name, rows) => {
    await expect(asMcp((tx) => put(tx, rows))).rejects.toThrow();
  });

  it('não altera linha de outro dono pelo id', async () => {
    await expect(asUser(db, USER_B, (tx) => put(tx, [{ ...txRow(901), row: { ...txRow(901).row, user_id: USER_B, account_id: ACC_B } }]), 'aal2')).rejects.toThrow();
  });

  it('exige aal2 ou o cliente confiável', async () => {
    await expect(asUser(db, USER_A, (tx) => put(tx, [txRow(6)]), 'aal1')).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => put(tx, [txRow(6)]), 'aal1', { client_id: OTHER })).rejects.toThrow();
    await expect(asUser(db, USER_A, (tx) => put(tx, [txRow(6)]), 'aal2')).resolves.toBeDefined();
  });

  it('anon não executa', async () => {
    const { rows } = await db.query<{ ok: boolean }>(`select has_function_privilege('anon', 'public.mcp_put_rows(jsonb)', 'execute') as ok`);
    expect(rows[0]!.ok).toBe(false);
  });
});

describe('acesso do conector por tabela', () => {
  const count = (t: string, aal: 'aal1' | 'aal2', extra = {}, user = USER_A) =>
    asUser(db, user, async (tx) => (await tx.query<{ n: number }>(`select count(*)::int as n from public.${t}`)).rows[0]!.n, aal, extra);

  it.each([...WRITABLE, 'accounts', 'categories'])('%s: lê com aal2 ou cliente confiável; aal1 comum e outro dono, não', async (t) => {
    expect(await count(t, 'aal1', { client_id: TRUSTED })).toBe(1);
    expect(await count(t, 'aal2')).toBe(1);
    expect(await count(t, 'aal1')).toBe(0);
    expect(await count(t, 'aal1', { client_id: OTHER })).toBe(0);
    expect(await count(t, 'aal1', { client_id: TRUSTED }, USER_B)).toBe(t === 'accounts' ? 1 : 0);
  });

  it.each(WRITABLE)('%s: o conector altera a própria linha', async (t) => {
    const n = await asMcp(async (tx) => (await tx.query(`update public.${t} set deleted_at = now() returning id`)).rows.length);
    expect(n).toBe(1);
  });

  it.each([['accounts', 'name'], ['categories', 'name']])('%s: o conector não grava; aal2 grava', async (t, col) => {
    const update = (tx: Tx) => tx.query(`update public.${t} set ${col} = 'Novo' returning id`).then((r) => r.rows.length, () => 0);
    const remove = (tx: Tx) => tx.query(`delete from public.${t} returning id`).then((r) => r.rows.length, () => 0);
    expect(await asMcp(update)).toBe(0);
    expect(await asMcp(remove)).toBe(0);
    expect(await asUser(db, USER_A, update, 'aal2')).toBe(1);
  });

  it('o conector não cria conta', async () => {
    await expect(asMcp((tx) => tx.query(`insert into public.accounts (name, kind) values ('Nova', 'cash')`))).rejects.toThrow();
  });

  it('nenhuma outra tabela aceita o conector', async () => {
    const { rows } = await db.query<{ tablename: string }>(
      `select distinct tablename from pg_policies where schemaname = 'public' and (qual like '%is_trusted_oauth_client%' or with_check like '%is_trusted_oauth_client%') order by 1`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([...WRITABLE, 'accounts', 'categories', 'events', 'reminders'].sort());
  });
});
