import { periodReturns, portfolio, portfolioReturns, type InvestmentsSnapshot } from '@glife/domain/finance';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';

import type { InvestmentsSlice, ShoppingSlice } from '@/shared/widgets';

import { investmentsSlice, shoppingSlice } from '../components/financeWidgets';
import { todayIso } from '../components/format';
import { useFinance } from './FinanceData';
import { useMarketData } from './useMarket';
import { useShopping } from './useShopping';

/** A conta dia a dia da carteira é pesada: espera a abertura do app terminar. */
const SETTLE_MS = 4000;

/** Só com sessão. null antes da primeira leitura. */
export function useShoppingWidgets(): ShoppingSlice | null {
  const snap = useShopping();
  return useMemo(() => (snap ? shoppingSlice(snap) : null), [snap]);
}

/** Só com sessão. null antes da primeira leitura. */
export function useInvestmentsWidgets(): InvestmentsSlice | null {
  const { investments } = useFinance();
  const today = todayIso();
  const [settled, setSettled] = useState<InvestmentsSnapshot | null>(null);
  useEffect(() => {
    const id = setTimeout(() => setSettled(investments), SETTLE_MS);
    return () => clearTimeout(id);
  }, [investments]);
  const { book } = useMarketData(settled);
  const input = useDeferredValue(useMemo(() => (settled ? { snap: settled, book } : null), [settled, book]), null);
  return useMemo(() => {
    if (!input) return null;
    const p = portfolio(input.snap.assets, input.snap.movements, today);
    const month = periodReturns(portfolioReturns(p, input.snap.movements, input.book, today).total, '1M', today);
    return investmentsSlice(p.total, p.groups.reduce((n, g) => n + g.assets.length, 0), month.pct);
  }, [input, today]);
}

/** Incluir e marcar um item e desmarcar a lista inteira. Só com sessão. */
export function useShoppingWidgetActions(): { addItem: (listId: string, id: string, name: string) => Promise<void>; setInCart: (id: string, on: boolean) => Promise<void>; uncheckAll: (listId: string) => Promise<void> } {
  const { repos } = useFinance();
  return useMemo(
    () => ({
      addItem: async (listId, id, name) => void (await repos.shopping.addItem(listId, name, id)),
      setInCart: async (id, on) => void (await repos.shopping.updateItem(id, { in_cart: on })),
      uncheckAll: async (listId) => void (await repos.shopping.uncheckAll(listId)),
    }),
    [repos],
  );
}
