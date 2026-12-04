// Sem tela: ao abrir o app (e quando a conexão volta), deixa prontos a cotação, o histórico e o CDI da carteira. Quando
// a pessoa chega em Investimentos, os números já estão no aparelho.
import { useEffect, useRef } from 'react';

import { useSyncOnline } from '@/shared/lib/powersync';

import { useFinance } from '../hooks/FinanceData';
import { useRefreshMarket } from '../hooks/useMarket';

export function MarketPrefetch() {
  const { investments, quoteRefresher } = useFinance();
  const online = useSyncOnline();
  const refreshMarket = useRefreshMarket();
  // Um ativo novo (ou outro código) também busca o seu histórico; mudança de preço não.
  const key = (investments?.assets ?? []).map((a) => `${a.kind}:${a.quote_symbol ?? ''}`).join('|');
  const latest = useRef(investments);
  useEffect(() => {
    latest.current = investments;
  }, [investments]);
  useEffect(() => {
    if (!online || !key || !latest.current) return;
    void quoteRefresher.refresh(latest.current);
    void refreshMarket(latest.current);
  }, [online, key, quoteRefresher, refreshMarket]);
  return null;
}
