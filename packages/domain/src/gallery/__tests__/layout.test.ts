import { describe, expect, it } from 'vitest';

import { monthLabel, planGallery, visibleIn, type LayoutPhoto, type PlacedPhoto } from '../index.ts';

// As fotos do protótipo aprovado: 8 em dezembro, 4 em novembro, 3 em julho.
const RATIOS: [string, number[]][] = [
  ['2026-12', [1, 1.333, 1, 1, 0.75, 0.75, 1, 1.333]],
  ['2026-11', [1.333, 1, 0.75, 0.75]],
  ['2026-07', [1.333, 1.333, 0.75]],
];
const photos: LayoutPhoto[] = RATIOS.flatMap(([month, list]) => list.map((ratio, i) => ({ id: `${month}-${i}`, ratio, month })));
const rowsOf = (list: PlacedPhoto[]) =>
  [...new Set(list.map((p) => p.y))].map((y) => list.filter((p) => p.y === y).sort((a, b) => a.x - b.x));
const overlap = (a: PlacedPhoto, b: PlacedPhoto) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe.each([344, 706, 1046, 1580])('fotos em linhas com %i px', (width) => {
  const compact = width < 480;
  const plan = planGallery(photos, width, compact);

  it('mostra todas, sem sobrepor e sem passar da borda', () => {
    expect(plan.photos.map((p) => p.id).sort()).toEqual(photos.map((p) => p.id).sort());
    plan.photos.forEach((a, i) => plan.photos.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
    for (const p of plan.photos) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(width + 1);
      expect(p.y + p.h).toBeLessThanOrEqual(plan.height);
    }
  });

  it('cada linha tem uma altura só e, antes da última do mês, ocupa a largura toda', () => {
    for (const { month } of plan.months) {
      const rows = rowsOf(plan.photos.filter((p) => p.id.startsWith(month)));
      rows.forEach((row, i) => {
        expect(new Set(row.map((p) => p.h)).size).toBe(1);
        const last = row.at(-1)!;
        if (i < rows.length - 1) expect(Math.abs(last.x + last.w - width)).toBeLessThanOrEqual(1);
      });
    }
  });

  it('cada mês tem seu título acima das fotos, com a contagem', () => {
    expect(plan.months.map((m) => [m.month, m.count])).toEqual([['2026-12', 8], ['2026-11', 4], ['2026-07', 3]]);
    for (const m of plan.months) {
      const tops = plan.photos.filter((p) => p.id.startsWith(m.month)).map((p) => p.y);
      expect(Math.min(...tops)).toBeGreaterThan(m.y);
    }
  });
});

describe('casos de borda', () => {
  it.each([[344, true], [1046, false]])('panorâmica e foto muito alta continuam tocáveis (%i px)', (width, compact) => {
    const odd = [10, 0.1, 1, 10, 0.1].map((ratio, i) => ({ id: `${i}`, ratio, month: '2026-12' }));
    for (const p of planGallery(odd, width, compact).photos) {
      expect(p.w).toBeGreaterThanOrEqual(44);
      expect(p.h).toBeGreaterThanOrEqual(44);
    }
  });

  it('proporção inválida não quebra a grade', () => {
    for (const ratio of [0, NaN, Infinity]) {
      const [p] = planGallery([{ id: 'a', ratio, month: '2026-12' }], 344, true).photos;
      expect(Number.isFinite(p!.w) && Number.isFinite(p!.h)).toBe(true);
    }
  });

  it('sem fotos ou sem largura não ocupa nada', () => {
    expect(planGallery([], 344, true)).toEqual({ photos: [], months: [], height: 0 });
    expect(planGallery(photos, 0, true).height).toBe(0);
  });

  it('3.000 fotos no mesmo mês em menos de 200 ms', () => {
    const many = Array.from({ length: 3000 }, (_, i) => ({ id: `${i}`, ratio: [1, 1.333, 0.75][i % 3]!, month: '2026-12' }));
    const start = performance.now();
    planGallery(many, 1580, false);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('o que aparece na tela', () => {
  it('só o que cruza a janela mais a margem', () => {
    const box = (id: string, y: number): PlacedPhoto => ({ id, x: 0, y, w: 100, h: 100 });
    const plan = { photos: [box('a', 0), box('b', 500), box('c', 1000), box('d', 2000)] };
    expect(visibleIn(plan, 500, 300, 0).map((p) => p.id)).toEqual(['b']);
    expect(visibleIn(plan, 500, 300, 400).map((p) => p.id)).toEqual(['b', 'c']);
  });
});

describe('nome do mês', () => {
  const now = new Date(2026, 11, 29);
  it('só mostra o ano quando não é o atual', () => {
    expect(monthLabel('2026-12', now)).toBe('Dezembro');
    expect(monthLabel('2025-03', now)).toBe('Março de 2025');
  });
});
