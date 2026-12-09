/**
 * Onde o aviso flutua: cada barra presa ao rodapé (abas, seleção, CTA) informa a distância do topo dela até a borda
 * de baixo da janela; o aviso fica `gap` acima da mais alta. Sem barra, fica `fallback` acima da área segura.
 */
export type Clearances<K> = ReadonlyMap<K, number>;

/** Grava (ou apaga, com `null`) a medida de uma barra. Devolve o mesmo mapa quando nada muda. */
export function setClearance<K>(bars: Clearances<K>, id: K, top: number | null): Clearances<K> {
  if (top === null ? !bars.has(id) : bars.get(id) === top) return bars;
  const next = new Map(bars);
  if (top === null) next.delete(id);
  else next.set(id, top);
  return next;
}

export function toastBottom<K>(bars: Clearances<K>, insetBottom: number, spacing: { gap: number; fallback: number }): number {
  const top = Math.max(0, ...bars.values());
  return top > 0 ? top + spacing.gap : insetBottom + spacing.fallback;
}
