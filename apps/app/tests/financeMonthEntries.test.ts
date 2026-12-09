import { describe, expect, it } from 'vitest';

import { monthEntries } from '../src/features/finance/view/timeline';

const tx = (id: string, date: string, type: 'expense' | 'income' | 'transfer', amount_cents: number, status = 'confirmed', deleted_at: string | null = null) => ({
  id,
  date,
  type,
  amount_cents,
  status,
  deleted_at,
});
const plan = (key: string, date: string, type: 'expense' | 'income' | 'transfer', amount_cents: number) => ({ key, date, type, amount_cents });

describe('monthEntries', () => {
  it('lançados do mês: só confirmados e vivos, com sinal pelo tipo', () => {
    const r = monthEntries({
      month: '2026-12',
      transactions: [
        tx('a', '2026-12-02', 'expense', 2350),
        tx('b', '2026-12-03', 'income', 1000),
        tx('c', '2026-12-04', 'transfer', 500),
        tx('d', '2026-11-30', 'expense', 1),
        tx('e', '2026-12-05', 'expense', 9, 'planned'),
        tx('f', '2026-12-06', 'expense', 9, 'confirmed', '2026-12-07'),
      ],
      planned: [],
    });
    expect(r.done.map((x) => [x.id, x.cents, x.transfer])).toEqual([
      ['a', -2350, false],
      ['b', 1000, false],
      ['c', 0, true],
    ]);
  });

  it('previstos do mês pela chave, fora do mês ficam de fora', () => {
    const r = monthEntries({ month: '2026-12', transactions: [], planned: [plan('p', '2026-12-10', 'income', 520000), plan('q', '2027-01-02', 'expense', 1)] });
    expect(r.planned.map((x) => [x.id, x.cents])).toEqual([['p', 520000]]);
  });
});

describe('inOut', () => {
  it('separa entradas e saídas sem transferências', async () => {
    const { inOut } = await import('../src/features/finance/view/timeline');
    const e = (cents: number, transfer = false) => ({ id: 'x', date: '2026-12-01', cents, transfer, ref: null });
    expect(inOut([e(1000), e(-300), e(-200), e(-999, true)])).toEqual({ inflow: 1000, outflow: 500 });
  });
});
