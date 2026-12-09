import { describe, expect, it } from 'vitest';

import { bestDayText, newAccountProblem } from '../src/features/finance/components/accountWizard';

describe('bestDayText', () => {
  it('sem fechamento pede o dia', () => {
    expect(bestDayText(null, 10)).toBe('Informe o fechamento e eu mostro o melhor dia de compra.');
  });
  it('com fechamento e vencimento', () => {
    expect(bestDayText(3, 10)).toBe('Melhor dia de compra: 3. O que você comprar a partir dele cai na fatura seguinte, que vence dia 10.');
  });
  it('com fechamento e sem vencimento', () => {
    expect(bestDayText(3, null)).toBe('Melhor dia de compra: 3. O que você comprar a partir dele cai na fatura seguinte.');
  });
});

describe('newAccountProblem', () => {
  const card = { card: true, name: 'Nubank', closing: 3, due: 10, payerId: 'a' };
  it('nome curto', () => {
    expect(newAccountProblem({ ...card, name: ' N ' })).toBe('Dê um nome para a conta');
  });
  it('cartão sem dias', () => {
    expect(newAccountProblem({ ...card, due: null })).toBe('Cartão precisa de fechamento e vencimento');
  });
  it('dia fora de 1 a 31', () => {
    expect(newAccountProblem({ ...card, closing: 32 })).toBe('Os dias vão de 1 a 31');
  });
  it('cartão sem conta pagadora', () => {
    expect(newAccountProblem({ ...card, payerId: null })).toBe('Cadastre antes a conta que paga a fatura');
  });
  it('conta não liga para dias', () => {
    expect(newAccountProblem({ card: false, name: 'Itaú', closing: null, due: null, payerId: null })).toBeNull();
  });
  it('cartão completo', () => {
    expect(newAccountProblem(card)).toBeNull();
  });
});
