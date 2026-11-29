import { currentInvoiceMonth, invoiceDates } from '@glife/domain/finance';
import { describe, expect, it } from 'vitest';

import {
  BANK_SHORTCUTS,
  CASH_SHORTCUTS,
  invoiceTimeline,
  nameReady,
  pendingInstallments,
  stepsFor,
  wrapDay,
} from '../src/features/finance/components/accountWizard';

describe('stepsFor', () => {
  it('cartão tem 5 etapas, com fatura e "em uso"', () => {
    const steps = stepsFor('credit_card');
    expect(steps).toEqual(['kind', 'name', 'invoice', 'inUse', 'review']);
    expect(steps).toContain('inUse');
  });

  it('contas têm 4 etapas, com saldo', () => {
    for (const kind of ['checking', 'savings', 'cash'] as const) {
      const steps = stepsFor(kind);
      expect(steps).toEqual(['kind', 'name', 'balance', 'review']);
      expect(steps).toContain('balance');
    }
  });
});

describe('nameReady', () => {
  it('pede pelo menos 2 letras sem contar os espaços', () => {
    expect(nameReady(' a ')).toBe(false);
    expect(nameReady('')).toBe(false);
    expect(nameReady('It')).toBe(true);
    expect(nameReady('  Nubank  ')).toBe(true);
  });
});

describe('wrapDay', () => {
  it('dá a volta entre 1 e 31', () => {
    expect(wrapDay(31, 1)).toBe(1);
    expect(wrapDay(1, -1)).toBe(31);
    expect(wrapDay(10, 1)).toBe(11);
    expect(wrapDay(10, -1)).toBe(9);
  });
});

describe('invoiceTimeline', () => {
  it('próxima fatura com fechamento e vencimento do domain e a véspera do fechamento', () => {
    const tl = invoiceTimeline('2026-11-26', 3, 10);
    expect(tl).toEqual({ closingDate: '2026-12-03', dueDate: '2026-12-10', lastPurchase: '2026-12-02', monthName: 'dezembro' });
    const cycle = { closing_day: 3, due_day: 10 };
    expect(invoiceDates(currentInvoiceMonth('2026-11-26', cycle), cycle)).toEqual({ closingDate: tl.closingDate, dueDate: tl.dueDate });
  });

  it('fechamento no dia 1: a última compra é o último dia do mês anterior', () => {
    const tl = invoiceTimeline('2026-11-26', 1, 8);
    expect(tl.closingDate).toBe('2026-12-01');
    expect(tl.lastPurchase).toBe('2026-11-30');
    expect(tl.dueDate).toBe('2026-12-08');
    expect(tl.monthName).toBe('dezembro');
  });

  it('vencimento antes do fechamento: a fatura vence no mês seguinte ao fechamento', () => {
    const tl = invoiceTimeline('2026-11-26', 28, 5);
    expect(tl).toEqual({ closingDate: '2026-11-28', dueDate: '2026-12-05', lastPurchase: '2026-11-27', monthName: 'dezembro' });
  });
});

describe('atalhos de nome', () => {
  it('bancos e carteiras do protótipo', () => {
    expect(BANK_SHORTCUTS).toEqual(['Nubank', 'Itaú', 'Inter', 'Mercado Pago', 'Bradesco', 'Caixa', 'Banco do Brasil', 'Santander']);
    expect(CASH_SHORTCUTS).toEqual(['Carteira', 'Cofrinho', 'Dinheiro em casa']);
  });
});

describe('pendingInstallments', () => {
  it('soma as parcelas que faltam, contando a atual', () => {
    expect(pendingInstallments([{ index: 4, count: 10 }, { index: 2, count: 3 }])).toBe(9);
    expect(pendingInstallments([])).toBe(0);
  });
});
