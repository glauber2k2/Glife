import { describe, expect, it } from 'vitest';

import { donutArcs, lineGeometry, nextSelection, rankBars, sampleIndices, smoothPath } from '../src/features/finance/components/charts/investGeometry';

describe('linha da carteira', () => {
  it('folga de 12% acima e abaixo, com 8 px de margem, e a referência na mesma escala', () => {
    const g = lineGeometry([[0, 10]], { width: 100, height: 140, reference: 5 });
    expect(g.xs).toEqual([0, 100]);
    expect(g.ys[0]![1]).toBeCloseTo(8 + (1.2 / 12.4) * 124);
    expect(g.ys[0]![0]).toBeCloseTo(8 + (11.2 / 12.4) * 124);
    expect(g.refY).toBeCloseTo(70);
    expect(g.ticks.map((k) => k.value)).toEqual([10, 5, 0]);
  });

  it('série constante fica no meio, com uma marca só', () => {
    const g = lineGeometry([[7, 7]], { width: 100, height: 140 });
    expect(g.ys[0]).toEqual([70, 70]);
    expect(g.ticks).toEqual([{ value: 7, y: 70 }]);
    expect(lineGeometry([[]], { width: 100, height: 140 }).ticks).toEqual([]);
  });

  it('poucos pontos espaçados por igual, sempre com o primeiro e o último', () => {
    expect(sampleIndices(367, 13)).toHaveLength(13);
    expect(sampleIndices(101, 5)).toEqual([0, 25, 50, 75, 100]);
    expect(sampleIndices(3, 13)).toEqual([0, 1, 2]);
    expect(sampleIndices(0, 13)).toEqual([]);
  });

  it('curva suave que passa por todos os pontos', () => {
    expect(smoothPath([0, 60], [10, 10])).toBe('M0.0 10.0C10.0 10.0 50.0 10.0 60.0 10.0');
    expect(smoothPath([0, 60, 120], [0, 30, 0])).toContain('60.0 30.0C');
  });
});

describe('rosca', () => {
  it('fatias com espaço entre elas, na ordem dada, sem fatia vazia', () => {
    const arcs = donutArcs(
      [
        { key: 'a', value: 75 },
        { key: 'b', value: 0 },
        { key: 'c', value: 25 },
      ],
      100,
      2,
    );
    expect(arcs.map((a) => a.key)).toEqual(['a', 'c']);
    expect(arcs[0]).toEqual({ key: 'a', length: 73, offset: 0 });
    expect(arcs[1]).toEqual({ key: 'c', length: 23, offset: -75 });
  });

  it('tocar de novo na fatia escolhida desmarca', () => {
    expect(nextSelection(null, 'a')).toBe('a');
    expect(nextSelection('a', 'a')).toBeNull();
    expect(nextSelection('a', 'b')).toBe('b');
  });
});

describe('barras do ranking', () => {
  it('divergente: positivo à direita do zero, negativo à esquerda', () => {
    const bars = rankBars([10, -5], true);
    expect(bars[0]).toEqual({ start: 0.5, size: 0.5, negative: false });
    expect(bars[1]).toEqual({ start: 0.25, size: 0.25, negative: true });
  });

  it('simples: do começo, proporcional ao maior', () => {
    expect(rankBars([8, 2], false)).toEqual([
      { start: 0, size: 1, negative: false },
      { start: 0, size: 0.25, negative: false },
    ]);
  });
});

