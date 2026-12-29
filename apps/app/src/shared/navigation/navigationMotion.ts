import type { Href } from 'expo-router';

/** A caixa de entrada ocupa um espaço no centro, mas nunca recebe a linha da aba ativa. */
function getTabSlot(index: number, tabCount: number) {
  const middle = Math.ceil(tabCount / 2);
  return index < middle ? index : index + 1;
}

/** Distâncias (px) das bordas da linha até as bordas da barra; `inset` recua a linha dentro do espaço da aba. */
export function getTabLineInsets(index: number, tabCount: number, barWidth: number, inset: number) {
  if (barWidth <= 0 || tabCount <= 0 || index < 0 || index >= tabCount) return null;
  const slots = tabCount + 1;
  const slot = getTabSlot(index, tabCount);
  const slotWidth = barWidth / slots;
  return { left: slot * slotWidth + inset, right: (slots - 1 - slot) * slotWidth + inset };
}

/**
 * A linha estica e recolhe: a borda do lado para onde vai parte primeiro (mola de toque)
 * e a outra segue depois (mola de ênfase, com atraso).
 */
export function getTabLineMotion(direction: -1 | 0 | 1) {
  return direction < 0 ? ({ left: 'lead', right: 'trail' } as const) : ({ left: 'trail', right: 'lead' } as const);
}

/** Posição x (px) da pílula da aba ativa: centrada na casa da aba (o + ocupa a casa do meio). */
export function getTabIndicatorX(index: number, tabCount: number, barWidth: number, indicatorWidth: number) {
  if (barWidth <= 0 || tabCount <= 0 || index < 0 || index >= tabCount) return null;
  const slots = tabCount + 1;
  const slotWidth = barWidth / slots;
  return getTabSlot(index, tabCount) * slotWidth + (slotWidth - indicatorWidth) / 2;
}

/** A tela ativa pediu para esconder as abas (`tabBarStyle: { display: 'none' }`, padrão do React Navigation). */
export function isTabBarHidden(options: { tabBarStyle?: unknown } | undefined): boolean {
  const style = options?.tabBarStyle;
  return !!style && typeof style === 'object' && (style as { display?: unknown }).display === 'none';
}

// Troca de tela (replace) que significa "voltar" leva `volta=1`; a pilha raiz anima a troca como voltar.
export const BACK_PARAM = 'volta';

/** O endereço com `volta=1` (texto ou objeto com params). */
export function asBackHref(href: Href): Href {
  if (typeof href === 'string') {
    const [path, hash] = href.split('#') as [string, string | undefined];
    const withParam = `${path}${path.includes('?') ? '&' : '?'}${BACK_PARAM}=1`;
    return (hash === undefined ? withParam : `${withParam}#${hash}`) as Href;
  }
  const obj = href as { pathname: string; params?: Record<string, unknown> };
  return { ...obj, params: { ...obj.params, [BACK_PARAM]: '1' } } as Href;
}

/** A rota chegou por uma troca de "voltar"? */
export function isBackParams(params: object | undefined): boolean {
  return (params as Record<string, unknown> | undefined)?.[BACK_PARAM] === '1';
}

/** Item que abre no lugar do que saiu da lista: o seguinte ou, no fim, o anterior. */
export function neighbour(ids: readonly string[], gone: string): string | null {
  const i = ids.indexOf(gone);
  if (i < 0) return ids[0] ?? null;
  return ids[i + 1] ?? ids[i - 1] ?? null;
}
