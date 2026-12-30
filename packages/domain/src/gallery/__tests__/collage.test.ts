import { describe, expect, it } from 'vitest';

import { planAlbum, type PlacedPhoto } from '../index.ts';

const RATIOS = [1, 1.333, 0.75, 1.333, 1, 0.75];
const list = (n: number, ratio?: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, ratio: ratio ?? RATIOS[i % RATIOS.length]! }));
const overlap = (a: PlacedPhoto, b: PlacedPhoto) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe.each([
  [344, 385, 6],
  [706, 607, 8],
  [640, 700, 8],
])('colagem em %i × %i', (width, height, gap) => {
  it.each([1, 2, 3, 4, 5, 6])('%i fotos enchem o retângulo sem sobrepor', (n) => {
    const plan = planAlbum(list(n), width, height, width < 480);
    expect(plan.photos.map((p) => p.id).sort()).toEqual(list(n).map((p) => p.id));
    plan.photos.forEach((a, i) => plan.photos.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
    const right = Math.max(...plan.photos.map((p) => p.x + p.w));
    expect(right).toBeLessThanOrEqual(width);
    expect(plan.height).toBeLessThanOrEqual(height);
    expect(Math.max(...plan.photos.map((p) => p.y + p.h))).toBe(plan.height);
    // Crescendo cada foto pelo vão, os retângulos cobrem a área toda: não há buraco na colagem.
    const covered = plan.photos.reduce((sum, p) => sum + (p.w + gap) * (p.h + gap), 0);
    expect(covered / ((right + gap) * (plan.height + gap))).toBeCloseTo(1, 1);
  });
});

describe('colagem', () => {
  it('panorâmica e foto muito alta continuam tocáveis', () => {
    const plan = planAlbum([...list(2, 10), ...list(2, 0.1).map((p) => ({ ...p, id: `alta-${p.id}` }))], 344, 385, true);
    for (const p of plan.photos) expect(Math.min(p.w, p.h)).toBeGreaterThanOrEqual(44);
  });
  it('uma foto só não estica além do que tem', () => {
    const { photos } = planAlbum([{ id: 'a', ratio: 0.75 }], 900, 600, false);
    expect(photos[0]!.w / photos[0]!.h).toBeLessThanOrEqual(0.75 * 1.36);
  });
  it('vazia, sem altura', () => expect(planAlbum([], 344, 385, true)).toEqual({ photos: [], height: 0 }));
  it('muitas viram linhas, depressa e sempre iguais', () => {
    const start = performance.now();
    const plan = planAlbum(list(300), 706, 607, false);
    expect(performance.now() - start).toBeLessThan(100);
    expect(plan.photos).toHaveLength(300);
    expect(planAlbum(list(300), 706, 607, false)).toEqual(plan);
    expect(planAlbum(list(5), 706, 607, false)).toEqual(planAlbum(list(5), 706, 607, false));
  });
});
