import { describe, expect, it } from 'vitest';
import { chartEntries } from '../charts.ts';
import { newAccount, newTransaction } from '../model.ts';
import { monthOverview, statement, type FinanceData } from '../overview.ts';

const USER = '00000000-0000-4000-8000-000000000001';
const bank = newAccount({ name: 'Conta', kind: 'checking', initial_balance_cents: 10000 }, USER);
const reserve = newAccount({ name: 'Reserva', kind: 'savings', is_reserve: true, annual_rate_bps: 1200, initial_balance_cents: 20000 }, USER);
const base: FinanceData = { accounts: [bank, reserve], transactions: [], categories: [], budgets: [], rules: [] };
const dividend = { key: 'dividend-1', type: 'income' as const, asset_id: 'asset-1', account_id: bank.id, amount_cents: 1500, date: '2026-11-30', description: 'Dividendo · Ativo' };

describe('integração de caixa, reservas e dividendos', () => {
  it('separa dinheiro reservado do saldo disponível sem perder patrimônio', () => {
    expect(monthOverview(base, [], '2026-11-30', '2026-11')).toMatchObject({ balanceToday: 10000, reservedBalance: 20000, totalBalance: 30000 });
  });
  it('classifica o dividendo no extrato e nos gráficos como receita uma única vez', () => {
    const data = { ...base, flows: [dividend] };
    const row = statement(bank, data, [], '2026-11-30', '2026-11-30').days.flatMap(d => d.entries).find(e => e.key === dividend.key);
    expect(row).toMatchObject({ type: 'income', amount: 1500 });
    const entries = chartEntries(data, []);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ kind: 'income', amount: 1500, planned: false, account_id: bank.id });
    expect(monthOverview(data, [], '2026-11-30', '2026-11').totalBalance).toBe(31500);
  });
  it('aportes e resgates permanecem fora das receitas dos gráficos', () => {
    expect(chartEntries({ ...base, flows: [{ ...dividend, type: 'transfer' }] }, [])).toEqual([]);
  });
  it('saldo de caixinha arquivada não desaparece ao corrigir uma transferência antiga', () => {
    const archived = { ...reserve, archived: true, initial_balance_cents: 0 };
    const withdrawal = newTransaction({ type: 'transfer', amount_cents: 10000, account_id: reserve.id, to_account_id: bank.id, date: '2026-11-30' }, USER);
    // Após retirar o aporte antigo, o resgate permanece e a reserva precisa mostrar a dívida.
    expect(monthOverview({ ...base, accounts: [bank, archived], transactions: [withdrawal] }, [], '2026-11-30', '2026-11'))
      .toMatchObject({ balanceToday: 20000, reservedBalance: -10000, totalBalance: 10000 });
  });
});
