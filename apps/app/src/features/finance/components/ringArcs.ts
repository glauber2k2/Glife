// Geometria do anel de arcos do topo de "Investimentos · começo": cada fatia vira um traço (dasharray/dashoffset)
// com uma folga entre os arcos para as pontas arredondadas não se tocarem.
export interface RingArc {
  /** onde o arco começa, em unidades de comprimento do perímetro */
  start: number;
  /** comprimento do arco (nunca negativo) */
  length: number;
}

/** `shares`: pesos relativos das fatias; `gap`: folga total entre arcos vizinhos (mesma unidade do perímetro). */
export function ringArcs(shares: readonly number[], circumference: number, gap: number): RingArc[] {
  const sum = shares.reduce((a, b) => a + Math.max(0, b), 0);
  if (sum <= 0) return shares.map(() => ({ start: 0, length: 0 }));
  let acc = 0;
  return shares.map((w) => {
    const slice = (Math.max(0, w) / sum) * circumference;
    const arc = { start: acc + gap / 2, length: Math.max(0, slice - gap) };
    acc += slice;
    return arc;
  });
}
