// Hooks finos sobre `marketData`: histórico dos ativos, ranking do mercado, busca enquanto digita e metas.
import type { CdiRate, InvestmentsSnapshot, PriceBook, Targets } from '@glife/domain/finance';
import type { MarketItem, MarketSort, MarketType, PricePoint, QuoteSource } from '@glife/domain/quotes';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';

import { todayIso } from '../components/format';
import type { MarketCache, MarketSnapshot } from '../data/marketCache';
import { cdiKey, cdiStart, createSearchController, marketRequests, priceBookOf, rankRequest, type LoadStatus } from '../data/marketData';
import { useFinance } from './FinanceData';

const NO_RATES: readonly CdiRate[] = [];

function useMarketSnapshot(market: MarketCache): MarketSnapshot {
  return useSyncExternalStore(market.subscribe, market.snapshot, market.snapshot);
}

/** Busca o que venceu do histórico e do CDI da carteira; a tela segue com o que já tem. */
export function useRefreshMarket(): (snapshot: InvestmentsSnapshot) => Promise<void> {
  const { quotes, cdi, market } = useFinance();
  return useCallback((snapshot) => market.refresh(marketRequests(snapshot, quotes, cdi, todayIso())), [quotes, cdi, market]);
}

/** Histórico diário dos ativos automáticos e taxas do CDI, do que está guardado no aparelho. */
export function useMarketData(snapshot: InvestmentsSnapshot | null): { book: PriceBook; cdi: readonly CdiRate[] } {
  const { market } = useFinance();
  const { values } = useMarketSnapshot(market);
  return useMemo(() => {
    const start = snapshot && cdiStart(snapshot, todayIso());
    return {
      book: priceBookOf(snapshot?.assets ?? [], (key) => values.get(key) as readonly PricePoint[] | undefined),
      cdi: (start && (values.get(cdiKey(start)) as readonly CdiRate[] | undefined)) || NO_RATES,
    };
  }, [snapshot, values]);
}

export function useMarketRank(source: QuoteSource, sort: MarketSort, type?: MarketType): { items: MarketItem[]; status: LoadStatus } {
  const { quotes, market } = useFinance();
  const { values, failed } = useMarketSnapshot(market);
  const request = useMemo(() => rankRequest(quotes, source, sort, type), [quotes, source, sort, type]);
  useEffect(() => void market.refresh([request]), [market, request]);
  const items = values.get(request.key) as MarketItem[] | undefined;
  if (items) return { items, status: items.length ? 'ok' : 'empty' };
  return { items: [], status: failed.has(request.key) ? 'offline' : 'loading' };
}

export function useSymbolSearch(query: string, types?: readonly MarketType[]): { items: MarketItem[]; status: LoadStatus } {
  const { quotes } = useFinance();
  const [result, setResult] = useState<{ items: MarketItem[]; status: LoadStatus }>({ items: [], status: 'idle' });
  const typesKey = (types ?? []).join(',');
  const controller = useMemo(
    () => createSearchController({ client: quotes, types: typesKey ? (typesKey.split(',') as MarketType[]) : undefined, onResult: (r) => setResult({ items: r.items, status: r.status }) }),
    [quotes, typesKey],
  );
  useEffect(() => () => controller.dispose(), [controller]);
  useEffect(() => controller.set(query), [controller, query]);
  return result;
}

export function useTargets(targets: Targets | null): { targets: Targets | null; save: (t: Targets) => Promise<void> } {
  const { repos } = useFinance();
  const save = useCallback(async (t: Targets) => {
    await repos.investments.setTargets(t);
  }, [repos]);
  return { targets, save };
}
