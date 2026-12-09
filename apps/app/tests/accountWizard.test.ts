import { describe, expect, it } from 'vitest';

import { nameReady, openingInvoiceCents, parcelProblem, pendingInstallments } from '../src/features/finance/components/accountWizard';

describe('nameReady', () => {
  it('pede pelo menos 2 letras sem contar os espaços', () => {
    expect(nameReady(' a ')).toBe(false);
    expect(nameReady('')).toBe(false);
    expect(nameReady('It')).toBe(true);
    expect(nameReady('  Nubank  ')).toBe(true);
  });
});

describe('pendingInstallments', () => {
  it('soma as parcelas que faltam, contando a atual', () => {
    expect(pendingInstallments([{ index: 4, count: 10 }, { index: 2, count: 3 }])).toBe(9);
    expect(pendingInstallments([])).toBe(0);
  });
});

describe('total da primeira fatura na revisão', () => {
  it('soma o saldo sem parcelas às parcelas atuais, uma vez por compra', () => {
    expect(openingInvoiceCents(40000, [{ cents: 10000 }])).toBe(50000);
    expect(openingInvoiceCents(null, [{ cents: 10000 }, { cents: 5000 }])).toBe(15000);
    expect(openingInvoiceCents(40000, [])).toBe(40000);
  });
});

describe('parcelProblem', () => {
  const ok = { description: 'Geladeira', cents: 38990, index: 4, count: 10 };
  it('aceita parcela atual entre 1 e o total, com total ≥ 2', () => {
    expect(parcelProblem(ok)).toBeNull();
    expect(parcelProblem({ ...ok, index: 1, count: 2 })).toBeNull();
    expect(parcelProblem({ ...ok, index: 10, count: 10 })).toBeNull();
  });

  it('diz o que falta ou está errado', () => {
    expect(parcelProblem({ ...ok, description: '  ' })).toBe('Diga o que foi comprado');
    expect(parcelProblem({ ...ok, cents: null })).toBe('Informe o valor da parcela');
    expect(parcelProblem({ ...ok, cents: 0 })).toBe('Informe o valor da parcela');
    expect(parcelProblem({ ...ok, count: 1, index: 1 })).toBe('O total precisa ser de pelo menos 2 parcelas');
    expect(parcelProblem({ ...ok, count: null })).toBe('O total precisa ser de pelo menos 2 parcelas');
    expect(parcelProblem({ ...ok, count: 121 })).toBe('O total pode ter no máximo 120 parcelas');
    expect(parcelProblem({ ...ok, index: 0 })).toBe('A parcela atual precisa estar entre 1 e o total');
    expect(parcelProblem({ ...ok, index: 11 })).toBe('A parcela atual precisa estar entre 1 e o total');
    expect(parcelProblem({ ...ok, index: null })).toBe('A parcela atual precisa estar entre 1 e o total');
  });
});
