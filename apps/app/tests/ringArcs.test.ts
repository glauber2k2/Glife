import { describe, expect, it } from 'vitest';

import { ringArcs } from '../src/features/finance/components/ringArcs';

describe('ringArcs', () => {
  it('divide o perímetro pelos pesos, com folga entre os arcos', () => {
    const arcs = ringArcs([50, 50], 100, 4);
    expect(arcs).toEqual([
      { start: 2, length: 46 },
      { start: 52, length: 46 },
    ]);
  });
  it('arcos não passam do perímetro nem se sobrepõem', () => {
    const arcs = ringArcs([40, 24, 18, 18], 360, 12);
    arcs.forEach((a, i) => {
      expect(a.start + a.length).toBeLessThanOrEqual(360);
      if (i > 0) expect(a.start).toBeGreaterThanOrEqual(arcs[i - 1]!.start + arcs[i - 1]!.length);
    });
  });
  it('folga maior que a fatia dá comprimento zero, e pesos zerados não geram NaN', () => {
    expect(ringArcs([1, 99], 100, 5)[0]!.length).toBe(0);
    expect(ringArcs([0, 0], 100, 4)).toEqual([
      { start: 0, length: 0 },
      { start: 0, length: 0 },
    ]);
  });
});
