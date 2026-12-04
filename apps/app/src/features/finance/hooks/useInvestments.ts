// Ativos e movimentos de investimento, ao vivo; e a atualização das cotações ao abrir as telas que mostram valor.
import type { InvestmentsSnapshot } from '@glife/domain/finance';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useSyncOnline } from '@/shared/lib/powersync';

import { useFinance } from './FinanceData';
import { useRefreshMarket } from './useMarket';

/** null enquanto a primeira leitura não termina. A leitura é uma só para o app: a tela abre já com os dados. */
export function useInvestments(): InvestmentsSnapshot | null {
  return useFinance().investments;
}

/**
 * Ao focar a tela (e ao reconectar com ela aberta), pede as cotações (> 30 min) e o histórico vencidos.
 * `refresh(true)` força (puxar para atualizar). Falha é silenciosa: a tela mostra o último preço com a data.
 */
export function useRefreshQuotes(snapshot: InvestmentsSnapshot | null) {
  const { quoteRefresher } = useFinance();
  const refreshMarket = useRefreshMarket();
  const online = useSyncOnline();
  const [refreshing, setRefreshing] = useState(false);
  // Códigos que o provedor não encontrou (keyOf): a tela avisa no lugar da data da cotação.
  const [notFound, setNotFound] = useState<ReadonlySet<string>>(() => quoteRefresher.notFound());
  const latest = useRef(snapshot);
  // Antes do efeito de foco (mesma ordem de declaração): ele lê a versão mais nova.
  useEffect(() => {
    latest.current = snapshot;
  }, [snapshot]);
  const ready = snapshot !== null;

  useFocusEffect(
    useCallback(() => {
      if (!ready || !online || !latest.current) return;
      void quoteRefresher.refresh(latest.current).then(() => setNotFound(quoteRefresher.notFound()));
      void refreshMarket(latest.current);
    }, [ready, online, quoteRefresher, refreshMarket]),
  );

  const refresh = useCallback(
    async (force = true) => {
      if (!latest.current) return true;
      setRefreshing(true);
      try {
        const ok = await quoteRefresher.refresh(latest.current, force);
        setNotFound(quoteRefresher.notFound());
        return ok;
      } finally {
        setRefreshing(false);
      }
    },
    [quoteRefresher],
  );
  return { refreshing, refresh, notFound };
}
