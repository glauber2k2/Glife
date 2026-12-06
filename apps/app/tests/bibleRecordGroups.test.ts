import { describe, expect, it } from 'vitest';

import { groupRecords, recordBucket } from '../src/features/bible/components/recordGroups';

const now = new Date(2026, 10, 27, 15, 0);

describe('marcações agrupadas por período (protótipo: Hoje · Esta semana · mês)', () => {
  it('hoje, esta semana (até 6 dias), depois o mês (com o ano se for outro)', () => {
    expect(recordBucket(new Date(2026, 10, 27, 8, 0).toISOString(), now)).toBe('Hoje');
    expect(recordBucket(new Date(2026, 10, 26, 23, 0).toISOString(), now)).toBe('Esta semana');
    expect(recordBucket(new Date(2026, 10, 21, 9, 0).toISOString(), now)).toBe('Esta semana');
    expect(recordBucket(new Date(2026, 10, 20, 9, 0).toISOString(), now)).toBe('Novembro');
    expect(recordBucket(new Date(2026, 9, 2, 9, 0).toISOString(), now)).toBe('Outubro');
    expect(recordBucket(new Date(2025, 10, 2, 9, 0).toISOString(), now)).toBe('Novembro de 2025');
  });

  it('agrupa na ordem em que vêm, sem repetir grupo', () => {
    const at = (m: number, d: number) => ({ at: new Date(2026, m, d, 9).toISOString() });
    const groups = groupRecords([at(10, 27), at(10, 25), at(9, 3), at(9, 1)], now);
    expect(groups.map((g) => [g.title, g.items.length])).toEqual([
      ['Hoje', 1],
      ['Esta semana', 1],
      ['Outubro', 2],
    ]);
  });
});
