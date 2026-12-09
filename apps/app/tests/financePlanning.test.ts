import { describe, expect, it } from 'vitest';

import { money } from '../src/features/finance/components/format';
import { budgetNote, budgetsToCopy, endAfterCount, frequencyText, perMonth } from '../src/features/finance/view/planning';

const brl = (c: number) => money(c).replace(/ /g, ' ');

describe('frequencyText', () => {
  it('mensal com dia', () => expect(frequencyText('monthly', 1, { day: 10 })).toBe('Mensal · dia 10'));
  it('intervalo de semanas', () => expect(frequencyText('weekly', 2)).toBe('A cada 2 semanas'));
  it('semanal simples', () => expect(frequencyText('weekly', 1)).toBe('Semanal'));
  it('anual com data', () => expect(frequencyText('yearly', 1, { next: '2027-02-15' })).toBe('Anual · 15/02'));
  it('a cada 3 meses', () => expect(frequencyText('monthly', 3, { day: 5 })).toBe('A cada 3 meses · dia 5'));
});

describe('perMonth', () => {
  it('mensal é o próprio valor', () => expect(perMonth(1000, 'monthly', 1)).toBe(1000));
  it('semanal vira média do mês', () => expect(perMonth(1200, 'weekly', 1)).toBe(5200));
  it('anual dividido por 12', () => expect(perMonth(12000, 'yearly', 1)).toBe(1000));
  it('a cada 2 meses pela metade', () => expect(perMonth(1000, 'monthly', 2)).toBe(500));
});

describe('budgetNote', () => {
  it('passou do limite', () => expect(budgetNote({ spent: 48690, planned: 0, limit: 40000 }, brl)).toEqual({ text: 'Passou R$ 86,90 do limite', tone: 'danger' }));
  it('sobra', () => expect(budgetNote({ spent: 81240, planned: 0, limit: 100000 }, brl)).toEqual({ text: 'Sobram R$ 187,60', tone: 'secondary' }));
  it('com os previstos passa', () => expect(budgetNote({ spent: 30000, planned: 20000, limit: 40000 }, brl)).toEqual({ text: 'Com os previstos passa R$ 100,00', tone: 'warning' }));
  it('previstos e sobra', () => expect(budgetNote({ spent: 10000, planned: 5000, limit: 40000 }, brl).text).toBe('R$ 50,00 previstos · sobram R$ 250,00'));
});

describe('endAfterCount', () => {
  it('mensal: a 3ª ocorrência a partir de 05/12 é 05/02', () => {
    expect(endAfterCount({ frequency: 'monthly', interval_count: 1, start_date: '2026-10-05' }, '2026-12-01', 3)).toBe('2027-02-05');
  });
  it('semanal a cada 2: a 2ª é 14 dias depois da 1ª', () => {
    expect(endAfterCount({ frequency: 'weekly', interval_count: 2, start_date: '2026-12-03' }, '2026-12-01', 2)).toBe('2026-12-17');
  });
  it('menos de 1 vez não define fim', () => {
    expect(endAfterCount({ frequency: 'monthly', interval_count: 1, start_date: '2026-10-05' }, '2026-12-01', 0)).toBeNull();
  });
});

describe('budgetsToCopy', () => {
  const b = (category_id: string, starts_month: string, amount_cents: number) =>
    ({ id: `${category_id}${starts_month}`, category_id, starts_month, amount_cents, deleted_at: null }) as never;
  it('copia o que o mês anterior tinha e este não tem igual', () => {
    const budgets = [b('a', '2026-10', 50_000), b('a', '2026-12', 60_000), b('b', '2026-11', 20_000), b('c', '2026-11', 10_000), b('c', '2026-12', 0)];
    expect(budgetsToCopy(['a', 'b', 'c', 'd'], '2026-12', budgets)).toEqual([
      { categoryId: 'a', cents: 50_000 },
      { categoryId: 'c', cents: 10_000 },
    ]);
  });
  it('nada a copiar quando o mês anterior não tinha orçamento', () => {
    expect(budgetsToCopy(['a'], '2026-12', [])).toEqual([]);
  });
});
