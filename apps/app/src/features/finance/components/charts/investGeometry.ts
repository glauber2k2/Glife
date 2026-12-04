// Geometria dos gráficos de Investimentos, pura (sem React) para testar: linha suave com poucos pontos, rosca com espaço
// entre fatias e barras simples ou divergentes.

export interface LineGeometry {
  /** posição x de cada ponto, em px */
  xs: number[];
  ys: number[][];
  /** y da linha de referência, se houver */
  refY: number | null;
  /** marcas da escala: topo, meio e base (uma só se o valor não muda) */
  ticks: { value: number; y: number }[];
}

/** Respiro acima e abaixo da linha: 12% da variação mais 8 px. */
const PAD = 0.12;
const MARGIN = 8;

/** Escala única para todas as séries (e a referência). */
export function lineGeometry(series: readonly (readonly number[])[], o: { width: number; height: number; reference?: number | null }): LineGeometry {
  const reference = o.reference ?? null;
  const n = Math.max(0, ...series.map((s) => s.length));
  const values = [...series.flat(), ...(reference === null ? [] : [reference])];
  const lo = values.length ? Math.min(...values) : 0;
  const hi = values.length ? Math.max(...values) : 0;
  const pad = (hi - lo) * PAD || 1;
  const y = (v: number) => MARGIN + (1 - (v - lo + pad) / (hi - lo + 2 * pad)) * (o.height - 2 * MARGIN);
  return {
    xs: Array.from({ length: n }, (_, i) => (n > 1 ? (i / (n - 1)) * o.width : 0)),
    ys: series.map((s) => s.map(y)),
    refY: reference === null ? null : y(reference),
    ticks: !values.length ? [] : (hi > lo ? [hi, (hi + lo) / 2, lo] : [hi]).map((value) => ({ value, y: y(value) })),
  };
}

/** Até `max` índices espaçados por igual, com o primeiro e o último: a linha fica limpa sem perder as pontas. */
export function sampleIndices(n: number, max: number): number[] {
  const count = Math.min(n, max);
  return Array.from({ length: count }, (_, i) => (count > 1 ? Math.round((i / (count - 1)) * (n - 1)) : 0));
}

/** Curva suave (Catmull-Rom) que passa por todos os pontos. */
export function smoothPath(xs: readonly number[], ys: readonly number[]): string {
  const f = (v: number) => v.toFixed(1);
  let d = ys.length ? `M${f(xs[0]!)} ${f(ys[0]!)}` : '';
  for (let i = 0; i < ys.length - 1; i++) {
    const before = Math.max(i - 1, 0);
    const after = Math.min(i + 2, ys.length - 1);
    d += `C${f(xs[i]! + (xs[i + 1]! - xs[before]!) / 6)} ${f(ys[i]! + (ys[i + 1]! - ys[before]!) / 6)}`;
    d += ` ${f(xs[i + 1]! - (xs[after]! - xs[i]!) / 6)} ${f(ys[i + 1]! - (ys[after]! - ys[i]!) / 6)}`;
    d += ` ${f(xs[i + 1]!)} ${f(ys[i + 1]!)}`;
  }
  return d;
}

/** Fatias da rosca como traço de círculo: comprimento (com `gap` a menos) e deslocamento (negativo, sentido horário). */
export function donutArcs(slices: readonly { key: string; value: number }[], circumference: number, gap: number): { key: string; length: number; offset: number }[] {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  if (total <= 0) return [];
  let acc = 0;
  const out: { key: string; length: number; offset: number }[] = [];
  for (const s of slices) {
    if (s.value <= 0) continue;
    const len = (s.value / total) * circumference;
    out.push({ key: s.key, length: Math.max(len - gap, 0.5), offset: acc === 0 ? 0 : -acc });
    acc += len;
  }
  return out;
}

export const nextSelection = (current: string | null, key: string): string | null => (current === key ? null : key);

/** Barra de cada valor como fração da trilha: `start` e `size` (0–1). Divergente: zero no meio. */
export function rankBars(values: readonly number[], diverging: boolean): { start: number; size: number; negative: boolean }[] {
  const max = Math.max(0, ...values.map(Math.abs)) || 1;
  return values.map((v) => {
    const negative = v < 0;
    if (!diverging) return { start: 0, size: Math.abs(v) / max, negative };
    const size = (Math.abs(v) / max) * 0.5;
    return { start: negative ? 0.5 - size : 0.5, size, negative };
  });
}
