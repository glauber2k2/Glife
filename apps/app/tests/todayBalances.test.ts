import { collectOccurrences, newAccount, newTransaction, type FinanceData } from '@glife/domain/finance';
import { describe, expect, it } from 'vitest';

import { createMoneyFormat } from '@/features/finance/components/format';
import { homeBalances } from '@/features/finance/components/charts/homeBalances';

const userId = 'b0620000-0000-4000-8000-000000000001';
const clock = () => new Date('2026-11-10T12:00:00Z');
const bank = newAccount({ name: 'Conta', kind: 'checking', initial_balance_cents: 15000 }, userId, clock);
const reserve = newAccount({ name: 'Caixinha', kind: 'savings', is_reserve: true, initial_balance_cents: 20000 }, userId, clock);
const card = newAccount({ name: 'Cartão', kind: 'credit_card', closing_day: 1, due_day: 20, payment_account_id: bank.id }, userId, clock);
const archived = newAccount({ name: 'Conta antiga', kind: 'checking', archived: true, initial_balance_cents: 90000 }, userId, clock);

const purchase = newTransaction({
  type: 'expense', amount_cents: 18000, date: '2026-11-25', account_id: card.id, invoice_month: '2026-12',
}, userId, clock);
const january = newTransaction({
  type: 'expense', status: 'planned', amount_cents: 7000, date: '2027-01-01', account_id: bank.id,
}, userId, clock);

const data: FinanceData = { accounts: [bank, reserve, card, archived], categories: [], budgets: [], rules: [], transactions: [purchase, january] };
const source = { data, today: '2026-12-10' as const, thisMonth: '2026-12' as const, occurrences: collectOccurrences(data, '2027-01-31') };

describe('saldo mostrado no Início', () => {
  it('mostra o caixa disponível e projeta a fatura do mês sem somar caixinha, cartão ou conta arquivada', () => {
    expect(homeBalances(source, createMoneyFormat(false))).toEqual({
      available: { label: 'Saldo disponível', amount: 'R$ 150,00' },
      projected: { label: 'Saldo previsto do mês', amount: '− R$ 30,00' },
      accessibilityLabel: 'Mês até agora. Saldo disponível: R$ 150,00. Saldo previsto do mês: − R$ 30,00. Abrir Finanças.',
    });
  });

  it('oculta valores e sinais no texto visível e na descrição acessível do card', () => {
    expect(homeBalances(source, createMoneyFormat(true))).toEqual({
      available: { label: 'Saldo disponível', amount: 'R$ ••••' },
      projected: { label: 'Saldo previsto do mês', amount: 'R$ ••••' },
      accessibilityLabel: 'Mês até agora. Saldo disponível: R$ ••••. Saldo previsto do mês: R$ ••••. Abrir Finanças.',
    });
  });
});
