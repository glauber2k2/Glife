import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AGENDA_TABLES, createAgendaRepository, type AgendaRows } from '../../packages/domain/src/agenda/index.ts';
import { DIET_TABLES, createDietRepository, type DietRows } from '../../packages/domain/src/diet/index.ts';
import { createFinanceRepositories, newAccount, newCategory, newInvestmentAsset } from '../../packages/domain/src/finance/index.ts';
import { createMemoryRowStore } from '../../packages/domain/src/testing/rowStoreMemory.ts';
import { createPostgrestFinanceStore } from '../functions/mcp/financeStore.ts';
import { createMcpHandler } from '../functions/mcp/handler.ts';
import { createMemoryNotesStore } from './notesMcpMemory.ts';
import { createFakePostgrest } from './support/fakePostgrest.ts';

vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));
vi.mock('@glife/domain/diet', () => import('../../packages/domain/src/diet/index.ts'));
vi.mock('@glife/domain/finance', () => import('../../packages/domain/src/finance/index.ts'));
vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));

const PUBLIC = 'https://projeto.supabase.co';
const CLIENT = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
const USER = '00000000-0000-4000-8000-00000000000a';
const MISSING = '00000000-0000-4000-8000-0000000000ff';
const NOW = () => new Date('2026-12-27T15:00:00Z');

const bank = newAccount({ name: 'Banco', kind: 'checking', initial_balance_cents: 100_000 }, USER);
const wallet = newAccount({ name: 'Carteira', kind: 'cash' }, USER);
const card = newAccount({ name: 'Cartão', kind: 'credit_card', closing_day: 20, due_day: 28, payment_account_id: bank.id }, USER);
const food = newCategory({ name: 'Mercado', kind: 'expense', color: 'sage', icon: 'tag' }, USER);
const salary = newCategory({ name: 'Salário', kind: 'income', color: 'teal', icon: 'tag' }, USER);
const fii = newInvestmentAsset({ name: 'CSHG', kind: 'reits', quote_symbol: 'HGLG11' }, USER);
const fii2 = newInvestmentAsset({ name: 'Maxi', kind: 'reits', quote_symbol: 'MXRF11' }, USER);
const cdb = newInvestmentAsset({ name: 'CDB', kind: 'fixed_income' }, USER);

function setup() {
  const fake = createFakePostgrest({ accounts: [bank, wallet, card], categories: [food, salary], investment_assets: [fii, fii2, cdb] });
  const repos = createFinanceRepositories(createPostgrestFinanceStore(fake.db, USER), USER, NOW);
  const diet = createDietRepository(createMemoryRowStore<DietRows>(DIET_TABLES, USER), USER, NOW);
  const agenda = createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
  const notes = createMemoryNotesStore(USER);
  const handler = createMcpHandler({
    verify: async () => ({ sub: USER, role: 'authenticated', aud: 'authenticated', iss: `${PUBLIC}/auth/v1`, client_id: CLIENT, aal: 'aal1', exp: Math.floor(Date.now() / 1000) + 3600 }),
    cfg: { publicUrl: PUBLIC, clientId: CLIENT, requireAal2: false },
    agendaFor: () => agenda,
    notesFor: () => notes,
    financeFor: () => repos,
    dietFor: () => diet,
    now: NOW,
  });
  const rpc = async (method: string, params?: unknown) =>
    (await (await handler(new Request(`${PUBLIC}/functions/v1/mcp`, { method: 'POST', headers: { Authorization: 'Bearer t' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }))).json()).result;
  const call = (name: string, args: unknown) => rpc('tools/call', { name, arguments: args });
  /** Chamada que precisa dar certo: devolve o conteúdo. */
  const ok = async (name: string, args: unknown = {}) => {
    const r = await call(name, args);
    if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
    expect(JSON.stringify(r.structuredContent)).not.toContain('user_id');
    return r.structuredContent;
  };
  const fails = async (name: string, args: unknown): Promise<string> => {
    const r = await call(name, args);
    expect(r.isError).toBe(true);
    return r.content[0].text;
  };
  return { fake, rpc, ok, fails };
}
let s: ReturnType<typeof setup>;
beforeEach(() => {
  s = setup();
});

const day = '2026-12-10';
const YEAR = { from: '2026-01-01', to: '2026-12-31' };
const spent = (cents: number, over: object = {}) => ({ type: 'expense', amount_cents: cents, date: day, account: bank.id, ...over });
const balance = async (id = bank.id) => (await s.ok('finance_accounts_list')).accounts.find((a: { id: string }) => a.id === id).balance_cents;

describe('extrato', () => {
  it('registra tudo num lote só, com saldo certo', async () => {
    const r = await s.ok('transactions_create', {
      transactions: [spent(1234, { category: food.id, description: 'Padaria' }), spent(500_00, { type: 'income', category: salary.id }), spent(20_00, { type: 'transfer', to_account: wallet.id }), spent(30_00, { account: card.id })],
    });
    expect(r.created).toHaveLength(4);
    expect(r.duplicates).toEqual([]);
    expect(s.fake.rpcs).toHaveLength(1);
    expect(r.created[3].invoice_month).toBe('2026-12');
    expect(await balance()).toBe(100_000 - 1234 + 50_000 - 2000);
    expect(await balance(wallet.id)).toBe(2000);
    expect(await balance(card.id)).toBe(3000);
  });

  it('o mesmo extrato de novo não duplica; allow_duplicates força', async () => {
    const extract = { transactions: [spent(500), spent(500), spent(900)] };
    expect((await s.ok('transactions_create', extract)).created).toHaveLength(3);
    const again = await s.ok('transactions_create', extract);
    expect(again.created).toEqual([]);
    expect(again.duplicates).toHaveLength(3);
    expect(s.fake.rows('transactions')).toHaveLength(3);
    expect((await s.ok('transactions_create', { transactions: [spent(500)], allow_duplicates: true })).created).toHaveLength(1);
  });

  it('extrato maior: só entra o que falta', async () => {
    await s.ok('transactions_create', { transactions: [spent(500)] });
    const r = await s.ok('transactions_create', { transactions: [spent(500), spent(700)] });
    expect(r.created.map((t: { amount_cents: number }) => t.amount_cents)).toEqual([700]);
    expect(r.duplicates[0].item.amount_cents).toBe(500);
  });

  it.each([
    ['conta', spent(1, { account: MISSING }), /Item 2: conta não encontrada/],
    ['categoria', spent(1, { category: salary.id }), /Item 2: a categoria não combina/],
    ['destino', spent(1, { type: 'transfer' }), /Item 2: transferência precisa/],
    ['fatura', spent(1, { type: 'transfer', to_account: card.id }), /Item 2: pagamento de fatura/],
  ])('um item inválido (%s): nada é gravado e o erro diz qual', async (_n, bad, message) => {
    expect(await s.fails('transactions_create', { transactions: [spent(100), bad] })).toMatch(message);
    expect(s.fake.rows('transactions')).toEqual([]);
  });

  it('falha do banco: nada fica pela metade', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    s.fake.failNextRpc();
    await s.fails('transactions_create', { transactions: [spent(1), spent(2)] });
    expect(s.fake.rows('transactions')).toEqual([]);
    vi.restoreAllMocks();
  });

  it('lista com filtros, edita, exclui e restaura', async () => {
    const { created } = await s.ok('transactions_create', { transactions: [spent(100, { description: 'Pão francês' }), spent(200, { date: '2026-12-11' })] });
    expect((await s.ok('transactions_list', { ...YEAR, query: 'pao' })).transactions).toHaveLength(1);
    const page = await s.ok('transactions_list', { ...YEAR, limit: 1 });
    expect([page.total, page.transactions[0].amount_cents]).toEqual([2, 200]);
    const edited = await s.ok('transaction_update', { transaction: created[0].id, amount_cents: 150, category: food.id });
    expect([edited.amount_cents, edited.category_id, edited.description]).toEqual([150, food.id, 'Pão francês']);
    expect(await s.fails('transaction_update', { transaction: created[0].id, category: salary.id })).toMatch(/não combina/);
    expect(await s.fails('transaction_update', { transaction: MISSING, amount_cents: 1 })).toMatch(/não encontrado/);
    const ids = created.map((t: { id: string }) => t.id);
    await s.ok('transactions_trash', { transactions: ids });
    expect((await s.ok('transactions_list', YEAR)).total).toBe(0);
    await s.ok('transactions_restore', { transactions: ids });
    expect((await s.ok('transactions_list', YEAR)).total).toBe(2);
  });
});

describe('proventos e investimentos', () => {
  const income = (asset: string, cents: number, over: object = {}) => ({ asset, kind: 'income', amount_cents: cents, date: day, account: bank.id, ...over });

  it('registra cada provento no ativo e soma no saldo da conta; reenviar não duplica', async () => {
    const print = { movements: [income(fii.id, 1100), income(fii2.id, 1100)] };
    expect((await s.ok('investment_movements_create', print)).created).toHaveLength(2);
    expect(s.fake.rpcs).toHaveLength(1);
    expect(await balance()).toBe(102_200);
    expect((await s.ok('investment_movements_create', print)).created).toEqual([]);
    expect((await s.ok('investment_movements_list', { ...YEAR, kind: 'income' })).movements.map((m: { asset_name: string }) => m.asset_name).sort()).toEqual(['CSHG', 'Maxi']);
    expect((await s.ok('investments_list')).assets.find((a: { id: string }) => a.id === fii.id).position.income_cents).toBe(1100);
  });

  it('provento registrado e depois no extrato (e o contrário): conta uma vez', async () => {
    await s.ok('investment_movements_create', { movements: [income(fii.id, 1100)] });
    const credit = spent(1100, { type: 'income' });
    const r = await s.ok('transactions_create', { transactions: [credit] });
    expect(r.created).toEqual([]);
    expect(r.duplicates[0].existing.kind).toBe('movement');

    const tx = (await s.ok('transactions_create', { transactions: [{ ...credit, amount_cents: 900 }] })).created[0];
    const back = await s.ok('investment_movements_create', { movements: [income(fii2.id, 900)] });
    expect(back.duplicates[0].existing).toEqual({ kind: 'transaction', id: tx.id });
    expect(await balance()).toBe(100_000 + 1100 + 900);
  });

  it.each([
    ['ativo', income(MISSING, 1), /Item 2: ativo não encontrado/],
    ['cotas', { asset: fii.id, kind: 'contribution', amount_cents: 1, date: day }, /Item 2: .*quantity/],
    ['futuro', income(fii.id, 1, { date: '2026-12-30' }), /Item 2: .*futura/],
    ['cartão', income(fii.id, 1, { account: card.id }), /Item 2: .*cartão/],
  ])('um movimento inválido (%s): nada é gravado', async (_n, bad, message) => {
    expect(await s.fails('investment_movements_create', { movements: [income(fii.id, 100), bad] })).toMatch(message);
    expect(s.fake.rows('investment_movements')).toEqual([]);
  });

  it('resgate maior que as cotas derruba o lote', async () => {
    await s.fails('investment_movements_create', {
      movements: [
        { asset: fii.id, kind: 'contribution', amount_cents: 1000, quantity: 1, date: day },
        { asset: fii.id, kind: 'withdrawal', amount_cents: 1000, quantity: 1.5, date: day },
      ],
    });
    expect(s.fake.rows('investment_movements')).toEqual([]);
  });

  it('ativo: cria com saldo inicial, edita, exclui com os movimentos e restaura', async () => {
    const a = await s.ok('investment_asset_create', { name: 'Petro', kind: 'stocks', quote_symbol: 'PETR4', opening: { invested_cents: 3000, quantity: 1.5, date: day } });
    const listed = async () => (await s.ok('investments_list')).assets.find((x: { id: string }) => x.id === a.id);
    expect((await listed()).position).toMatchObject({ invested_cents: 3000, quantity: 1.5, current_cents: null });
    expect((await s.ok('investment_asset_update', { asset: a.id, institution: 'Corretora' })).institution).toBe('Corretora');
    const { movement_ids } = await s.ok('investment_asset_trash', { asset: a.id });
    expect(movement_ids).toHaveLength(1);
    expect(await listed()).toBeUndefined();
    await s.ok('investment_asset_restore', { asset: a.id, movement_ids });
    expect((await listed()).position.quantity).toBe(1.5);
    expect(await s.fails('investment_asset_create', { name: 'X', kind: 'stocks' })).toMatch(/quote_symbol/);
  });

  it('movimento: edita, exclui e restaura', async () => {
    const m = (await s.ok('investment_movements_create', { movements: [{ asset: cdb.id, kind: 'contribution', amount_cents: 5000, date: day }] })).created[0];
    expect((await s.ok('investment_movement_update', { movement: m.id, amount_cents: 6000 })).amount_cents).toBe(6000);
    await s.ok('investment_movement_trash', { movement: m.id });
    expect((await s.ok('investment_movements_list', YEAR)).total).toBe(0);
    await s.ok('investment_movement_restore', { movement: m.id });
    expect((await s.ok('investment_movements_list', YEAR)).total).toBe(1);
  });
});

describe('compras', () => {
  it('lista e itens: cria, edita, move e exclui', async () => {
    const list = await s.ok('shopping_list_create', { name: 'Mercado', category: food.id });
    const other = await s.ok('shopping_list_create', { name: 'Farmácia' });
    const { items } = await s.ok('shopping_items_add', { list: list.id, items: [{ name: 'Café', quantity: 2, unit_price_cents: 1500 }, { name: 'Pão' }] });
    expect(items).toHaveLength(2);
    await s.ok('shopping_item_update', { item: items[1].id, in_cart: true });
    const seen = (await s.ok('shopping_list', { list: list.id })).lists[0];
    expect([seen.pending, seen.total_cents, seen.total_is_partial, seen.category_id]).toEqual([1, 3000, true, food.id]);
    expect((await s.ok('shopping_item_move', { item: items[1].id, list: other.id })).list_id).toBe(other.id);
    await s.ok('shopping_items_trash', { items: [items[0].id] });
    expect((await s.ok('shopping_list', { list: list.id })).lists[0].items).toEqual([]);
    expect((await s.ok('shopping_list_update', { list: list.id, name: 'Feira' })).name).toBe('Feira');
    await s.ok('shopping_list_trash', { list: list.id });
    expect(await s.fails('shopping_list', { list: list.id })).toMatch(/não encontrado/);
    expect((await s.ok('shopping_list')).lists).toHaveLength(1);
  });

  it('excluir vários com um inexistente: nenhum sai', async () => {
    const list = await s.ok('shopping_list_create', { name: 'Mercado' });
    const { items } = await s.ok('shopping_items_add', { list: list.id, items: [{ name: 'Café' }] });
    await s.fails('shopping_items_trash', { items: [items[0].id, MISSING] });
    expect((await s.ok('shopping_list')).lists[0].items).toHaveLength(1);
  });
});

describe('dieta', () => {
  it('plano, refeições e metas: cria, edita, lista e exclui', async () => {
    const plan = await s.ok('meal_plan_create', { name: 'Almoço', time: '12:00', weekdays: [1, 3], kcal: 600 });
    expect(plan.weekdays).toEqual([1, 3]);
    expect((await s.ok('meal_plan_update', { plan: plan.id, weekdays: [0, 6] })).weekdays).toEqual([0, 6]);
    const meal = await s.ok('meal_log_create', { date: day, time: '12:10', plan: plan.id });
    expect([meal.description, meal.kcal, meal.plan_id]).toEqual(['Almoço', 600, plan.id]);
    expect((await s.ok('meal_log_update', { meal: meal.id, description: 'Salada', plan: null })).plan_id).toBeNull();
    await s.ok('diet_goals_set', { kcal_target: 2000 });
    expect(await s.ok('diet_goals_set', { protein_g_target: 120.5 })).toMatchObject({ kcal_target: 2000, protein_g_target: 120.5 });
    const seen = await s.ok('diet_list', { from: day, to: day });
    expect([seen.plan.length, seen.meals.length, seen.goals.kcal_target]).toEqual([1, 1, 2000]);
    expect((await s.ok('diet_list', { from: '2026-12-11', to: '2026-12-12' })).meals).toEqual([]);
    await s.ok('meal_log_trash', { meal: meal.id });
    await s.ok('meal_plan_trash', { plan: plan.id });
    const empty = await s.ok('diet_list', { from: day, to: day });
    expect([empty.plan, empty.meals]).toEqual([[], []]);
    expect(await s.fails('meal_log_create', { date: day, time: '12:00' })).toMatch(/Diga o que comeu/);
  });
});

describe('catálogo', () => {
  it('toda ferramenta listada tem executor e recusa campo desconhecido', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { tools } = await s.rpc('tools/list');
    expect(new Set(tools.map((t: { name: string }) => t.name)).size).toBe(tools.length);
    for (const t of tools) {
      expect(await s.fails(t.name, { campo_inventado: 1 }), t.name).toMatch(/Entrada inválida/);
      expect(t.annotations.destructiveHint, t.name).toBe(/_trash$/.test(t.name));
    }
    vi.restoreAllMocks();
  });

  it('as instruções citam a data de hoje e o fluxo dos prints', async () => {
    const { instructions } = await s.rpc('initialize', {});
    expect(instructions).toContain('2026-12-27');
    expect(instructions).toContain('transactions_create');
    expect(instructions).toContain('investment_movements_create');
  });
});
