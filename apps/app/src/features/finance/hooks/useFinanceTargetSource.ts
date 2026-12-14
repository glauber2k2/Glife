import { useMemo } from 'react';

import { matchByTitle, type TargetSource } from '@/features/links';

import { useFinanceMaybe } from './FinanceData';
import { assetCode, assetTitle } from '../components/investmentFormat';

/** Lançamentos sugeridos no `[[`: os dos últimos 12 meses (os mais recentes primeiro). */
const TX_SEARCH_DAYS = 365;
const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Lançamentos (abrem o extrato da conta) e ativos como alvo de vínculos e avisos; vazio sem sessão. */
export function useFinanceTargetSources(): TargetSource[] {
  const repos = useFinanceMaybe()?.repos ?? null;
  return useMemo(() => {
    if (!repos) return [];
    const tx: TargetSource = {
      type: 'tx',
      table: 'transactions',
      noun: 'Este lançamento',
      href: async (id) => {
        const tx = await repos.transactions.get(id);
        return tx ? `/financas/conta/${tx.account_id}` : null;
      },
      restore: async (id) => void (await repos.transactions.restore(id)),
      kindLabel: 'Lançamento',
      title: async (id) => {
        const tx = await repos.transactions.get(id);
        return tx && tx.deleted_at === null ? tx.description || 'Lançamento' : null;
      },
      search: async (query, limit) => {
        const to = new Date();
        const from = new Date(to.getTime() - TX_SEARCH_DAYS * 86_400_000);
        const list = (await repos.transactions.listRange({ from: isoDay(from), to: isoDay(to) })).filter((t) => t.deleted_at === null).reverse();
        return matchByTitle(list, query, (t) => t.description, limit).map((t) => ({ id: t.id, title: t.description || 'Lançamento' }));
      },
    };
    const asset: TargetSource = {
      type: 'asset',
      table: 'investment_assets',
      noun: 'Este ativo',
      routePrefix: '/financas/investimento/',
      href: async (id) => `/financas/investimento/${id}`,
      kindLabel: 'Investimento',
      title: async (id) => {
        const found = (await repos.investments.snapshot()).assets.find((a) => a.id === id);
        return found ? assetTitle(found) : null;
      },
      search: async (query, limit) =>
        matchByTitle((await repos.investments.snapshot()).assets, query, (a) => `${assetCode(a) ?? ''} ${a.name}`.trim(), limit).map((a) => ({ id: a.id, title: assetTitle(a) })),
    };
    return [tx, asset];
  }, [repos]);
}
