// As fatias de compras e investimentos nos widgets. Puras.
import type { ShoppingSnapshot } from '@glife/domain/finance';

import type { InvestmentsSlice, ShoppingSlice } from '@/shared/widgets';

/** Pontos bastantes para a linha do mês num widget. */
const LINE_POINTS = 32;

/** A lista em uso: a que tem itens e foi mexida por último. */
export function shoppingSlice({ lists, items }: ShoppingSnapshot): ShoppingSlice {
  const all = lists.map((list) => {
    const own = items.filter((i) => i.list_id === list.id);
    return { list, own, at: own.reduce((max, i) => (i.updated_at > max ? i.updated_at : max), list.updated_at) };
  });
  const [pick] = all.sort((a, b) => Number(b.own.length > 0) - Number(a.own.length > 0) || (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  if (!pick) return { list: null };
  return { list: { id: pick.list.id, name: pick.list.name, items: pick.own.map((i) => ({ id: i.id, name: i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name, on: i.in_cart })) } };
}

/** Rendimento do mês. `pct`: um ponto por dia, 0.018 = 1,8%. */
export function investmentsSlice(totalCents: number, assets: number, pct: readonly number[]): InvestmentsSlice {
  if (!assets) return { portfolio: null };
  const step = (pct.length - 1) / (LINE_POINTS - 1);
  const line = pct.length <= LINE_POINTS ? [...pct] : Array.from({ length: LINE_POINTS }, (_, i) => pct[Math.round(i * step)]!);
  return { portfolio: { totalCents, monthPct: pct.at(-1) ?? 0, line: line.map((v) => Math.round(v * 1e5) / 1e5) } };
}
