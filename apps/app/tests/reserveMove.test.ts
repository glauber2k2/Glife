import { describe, expect, it } from 'vitest';

import { reserveMoveProblem } from '../src/features/finance/components/reserves';

const money = (c: number) => `R$ ${c / 100}`;

describe('guardar e resgatar da caixinha', () => {
  it('pede o valor', () => {
    expect(reserveMoveProblem({ kind: 'deposit', cents: null, reserveBalance: 0, accountId: 'a' }, money)).toBe('Informe o valor');
    expect(reserveMoveProblem({ kind: 'deposit', cents: 0, reserveBalance: 0, accountId: 'a' }, money)).toBe('Informe o valor');
  });
  it('guardar e resgatar precisam de conta; rendimento não', () => {
    expect(reserveMoveProblem({ kind: 'deposit', cents: 100, reserveBalance: 0, accountId: null }, money)).toBe('Escolha a conta');
    expect(reserveMoveProblem({ kind: 'income', cents: 100, reserveBalance: 0, accountId: null }, money)).toBeNull();
  });
  it('não resgata mais do que a caixinha tem', () => {
    expect(reserveMoveProblem({ kind: 'withdrawal', cents: 500, reserveBalance: 300, accountId: 'a' }, money)).toBe('A caixinha tem só R$ 3');
    expect(reserveMoveProblem({ kind: 'withdrawal', cents: 300, reserveBalance: 300, accountId: 'a' }, money)).toBeNull();
  });
  it('guardar pode passar do saldo da caixinha', () => {
    expect(reserveMoveProblem({ kind: 'deposit', cents: 500, reserveBalance: 0, accountId: 'a' }, money)).toBeNull();
  });
});
