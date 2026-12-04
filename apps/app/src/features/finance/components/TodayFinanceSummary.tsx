// Números de Finanças que o Início mostra (Seu dia e o atalho em arte): saldo do mês, gasto de hoje e a carteira.
// Tudo vem do banco local (sem esperar a rede); as cotações vencidas são pedidas em segundo plano.
import { portfolio } from '@glife/domain/finance';
import type { ReactNode } from 'react';

import { useFinanceMaybe } from '../hooks/FinanceData';
import { useChartsSource } from '../hooks/useCharts';
import { useInvestments, useRefreshQuotes } from '../hooks/useInvestments';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { homeBalances } from './charts/homeBalances';
import { pctSigned } from './investmentFormat';
import { spentOn } from './todayFinance';

export interface TodayFinance {
  /** "Saldo disponível" do mês (ou a máscara, com valores ocultos) */
  monthBalance: string;
  /** soma das despesas confirmadas de hoje */
  spentToday: string;
  /** "+3,20% de resultado" / "R$ 38.540,12 investidos"; null sem ativos */
  investments: string | null;
  /** há conta cadastrada (sem conta, o atalho convida a começar) */
  hasAccounts: boolean;
}

/** Entrega o resumo (ou null enquanto lê / sem sessão) para o Início desenhar. */
export function TodayFinanceSummary({ children }: { children: (summary: TodayFinance | null) => ReactNode }) {
  return useFinanceMaybe() ? <Summary>{children}</Summary> : <>{children(null)}</>;
}

function Summary({ children }: { children: (summary: TodayFinance | null) => ReactNode }) {
  const fmt = useMoneyFormat();
  const src = useChartsSource();
  const invest = useInvestments();
  useRefreshQuotes(invest);
  if (!src) return <>{children(null)}</>;
  const hasAccounts = src.data.accounts.some((a) => !a.archived);
  const p = invest && invest.assets.length > 0 ? portfolio(invest.assets, invest.movements, src.today) : null;
  const investments = !p ? null : p.invested > 0 && !fmt.hidden ? `${pctSigned(p.result / p.invested)} de resultado` : `${fmt.money(p.total)} investidos`;
  return (
    <>
      {children({
        monthBalance: homeBalances(src, fmt).available.amount,
        spentToday: fmt.money(spentOn(src.data, src.today)),
        investments,
        hasAccounts,
      })}
    </>
  );
}
