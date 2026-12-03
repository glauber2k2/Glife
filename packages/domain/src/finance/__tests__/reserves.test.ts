import { describe, expect, it } from 'vitest';

import { createInMemoryFinance } from '../../testing/financeMemory.ts';
import { accountBalance, monthSummary } from '../ledger.ts';
import { accountSchema, newAccount } from '../model.ts';
import { parseReserveAnnualRate, reserveAnnualEstimate } from '../reserves.ts';

const USER = '11110000-0000-4000-8000-000000000001';
const DATE = '2026-11-30';
const options = { from: '0001-01-01', to: '9999-12-31' };

async function setup() {
  const finance = createInMemoryFinance(USER, () => new Date(2026, 10, 30, 12));
  const bank = await finance.accounts.create({ name: 'Conta', kind: 'checking', initial_balance_cents: 50_000 });
  const reserve = await finance.accounts.create({ name: 'Emergência', kind: 'savings', is_reserve: true, annual_rate_bps: 1200 });
  const input = { id: 'deadbeef-0000-4000-8000-000000000001', kind: 'deposit' as const, reserveId: reserve.id, accountId: bank.id, cents: 10_000, date: DATE };
  return { finance, reserve, bank, input };
}

describe('metadados de caixinha', () => {
  it('poupança antiga e linhas com colunas nulas recebem os padrões', () => {
    const old = newAccount({ name: 'Poupança', kind: 'savings' }, USER);
    expect(old).toMatchObject({ is_reserve: false, annual_rate_bps: 0 });
    expect(accountSchema.parse({ ...old, is_reserve: null, annual_rate_bps: null })).toMatchObject({
      is_reserve: false, annual_rate_bps: 0,
    });
  });

  it.each([-1, Infinity, NaN, 0.5, Number.MAX_SAFE_INTEGER + 1])('recusa taxa inválida %s', (annual_rate_bps) => {
    expect(() => newAccount({ name: 'Reserva', kind: 'savings', is_reserve: true, annual_rate_bps }, USER))
      .toThrow(expect.objectContaining({ code: 'validation' }));
  });

  it('cria caixinha já com valor inicial', async () => {
    const finance = createInMemoryFinance(USER, () => new Date(2026, 10, 30, 12));
    const reserve = await finance.accounts.create({ name: 'Viagem', kind: 'savings', is_reserve: true, initial_balance_cents: 25_000 });
    expect(accountBalance(reserve, [])).toBe(25_000);
  });

  it('permite metadados de reserva somente na poupança identificada', () => {
    expect(() => newAccount({ name: 'Reserva', kind: 'checking', is_reserve: true }, USER))
      .toThrow(expect.objectContaining({ code: 'validation' }));
    expect(() => newAccount({ name: 'Poupança', kind: 'savings', annual_rate_bps: 1200 }, USER))
      .toThrow(expect.objectContaining({ code: 'validation' }));
  });
});

describe('movimentações da caixinha', () => {
  it('guardar e resgatar preservam patrimônio e o mesmo pedido não registra duas vezes', async () => {
    const { finance, reserve, bank, input } = await setup();
    const first = await finance.transactions.recordReserveMovement(input);
    const retry = await finance.transactions.recordReserveMovement(input);
    expect(first).toEqual(retry);
    expect(first).toMatchObject({ type: 'transfer', account_id: bank.id, to_account_id: reserve.id, status: 'confirmed' });
    await finance.transactions.recordReserveMovement({
      ...input, id: 'deadbeef-0000-4000-8000-000000000002', kind: 'withdrawal', cents: 2000,
    });
    const transactions = await finance.transactions.listRange(options);
    expect(transactions).toHaveLength(2);
    expect(accountBalance(bank, transactions)).toBe(42_000);
    expect(accountBalance(reserve, transactions)).toBe(8000);
    expect(monthSummary('2026-11', { transactions, accounts: [bank, reserve], occurrences: [] })).toMatchObject({
      income: { confirmed: 0 }, expense: { confirmed: 0 },
    });
    await expect(finance.transactions.recordReserveMovement({ ...input, cents: 20_000 })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('rendimento é receita confirmada e editar a taxa preserva o histórico', async () => {
    const { finance, reserve, bank, input } = await setup();
    const income = await finance.transactions.recordReserveMovement({
      ...input, kind: 'income', accountId: undefined, cents: 756,
    });
    const updated = await finance.accounts.update(reserve.id, { annual_rate_bps: 800 });
    const transactions = await finance.transactions.listRange(options);
    expect(updated.annual_rate_bps).toBe(800);
    expect(transactions).toEqual([income]);
    expect(income).toMatchObject({ type: 'income', account_id: reserve.id, to_account_id: null, amount_cents: 756 });
    expect(accountBalance(updated, transactions)).toBe(756);
    expect(monthSummary('2026-11', { transactions, accounts: [bank, reserve], occurrences: [] }).income.confirmed).toBe(756);
  });

  it('recusa cartão, conta arquivada, data inválida e valor inválido sem gravar movimentos', async () => {
    const { finance, reserve, bank, input } = await setup();
    const card = await finance.accounts.create({
      name: 'Cartão', kind: 'credit_card', closing_day: 14, due_day: 21, payment_account_id: bank.id,
    });
    const archived = await finance.accounts.create({ name: 'Conta antiga', kind: 'cash', archived: true });
    const invalidInputs = [
      { accountId: card.id },
      { accountId: card.id, kind: 'withdrawal' as const },
      { accountId: archived.id },
      { accountId: reserve.id },
      { reserveId: bank.id },
      { cents: 0 },
      { cents: 0.5 },
      { date: '2026-11-31' },
      { date: '2026-12-01' },
    ];
    for (const change of invalidInputs) {
      await expect(finance.transactions.recordReserveMovement({ ...input, ...change })).rejects.toMatchObject({ code: 'validation' });
    }
    expect(await finance.transactions.listRange(options)).toEqual([]);
  });

  it('permite outra caixinha como contrapartida e recusa caixinha como pagadora de cartão', async () => {
    const { finance, reserve, input } = await setup();
    const otherReserve = await finance.accounts.create({ name: 'Viagem', kind: 'savings', is_reserve: true });
    await expect(finance.accounts.create({
      name: 'Cartão', kind: 'credit_card', closing_day: 14, due_day: 21, payment_account_id: reserve.id,
    })).rejects.toMatchObject({ code: 'validation' });
    const transfer = await finance.transactions.recordReserveMovement({ ...input, accountId: otherReserve.id });
    expect(transfer).toMatchObject({ type: 'transfer', account_id: otherReserve.id, to_account_id: reserve.id });
  });

  it('arquivamento e remoção bloqueiam saldo diferente de zero e preservam histórico no arquivamento', async () => {
    const { finance, reserve, input } = await setup();
    const deposit = await finance.transactions.recordReserveMovement(input);
    await expect(finance.accounts.archive(reserve.id)).rejects.toMatchObject({ code: 'conflict' });
    await expect(finance.accounts.update(reserve.id, { archived: true, initial_balance_cents: -input.cents }))
      .rejects.toMatchObject({ code: 'conflict' });
    await expect(finance.accounts.remove(reserve.id)).rejects.toMatchObject({ code: 'conflict' });
    const withdrawal = await finance.transactions.recordReserveMovement({
      ...input, id: 'deadbeef-0000-4000-8000-000000000002', kind: 'withdrawal',
    });
    await expect(finance.accounts.archive(reserve.id)).resolves.toMatchObject({ archived: true });
    await expect(finance.accounts.remove(reserve.id)).rejects.toMatchObject({ code: 'conflict' });
    expect(await finance.transactions.listRange(options)).toEqual([deposit, withdrawal]);
  });

  it('permite excluir caixinha vazia que nunca teve movimentos', async () => {
    const { finance, reserve } = await setup();
    await finance.accounts.remove(reserve.id);
    expect(await finance.accounts.get(reserve.id)).toBeNull();
  });
});

describe('simulação anual da caixinha', () => {
  it('arredonda em centavos e nunca estima rendimento positivo para um saldo negativo', () => {
    expect(reserveAnnualEstimate(100_000, 1200)).toBe(12_000);
    expect(reserveAnnualEstimate(101, 5000)).toBe(51);
    expect(reserveAnnualEstimate(-100_000, 1200)).toBe(0);
    expect(reserveAnnualEstimate(100_000, 0)).toBe(0);
    expect(reserveAnnualEstimate(Number.MAX_SAFE_INTEGER, 10_000)).toBe(Number.MAX_SAFE_INTEGER);
    expect(reserveAnnualEstimate(Number.MAX_SAFE_INTEGER, 20_000)).toBeNull();
  });

  it('interpreta a taxa opcional como percentual com até duas casas decimais', () => {
    expect(parseReserveAnnualRate('')).toBe(0);
    expect(parseReserveAnnualRate('12')).toBe(1200);
    expect(parseReserveAnnualRate('12,25')).toBe(1225);
    expect(parseReserveAnnualRate('12.25')).toBe(1225);
    expect(parseReserveAnnualRate('1,001')).toBeNull();
    expect(parseReserveAnnualRate('-1')).toBeNull();
    expect(parseReserveAnnualRate('1e2')).toBeNull();
    expect(parseReserveAnnualRate('90071992547409,92')).toBeNull();
  });
});
