import { monthOverview } from '@glife/domain/finance';

import type { ChartsSource } from '../../hooks/useCharts';
import type { MoneyFormat } from '../format';

export function homeBalances({ data, occurrences, today, thisMonth }: Pick<ChartsSource, 'data' | 'occurrences' | 'today' | 'thisMonth'>, { balance }: MoneyFormat) {
  const overview = monthOverview(data, occurrences, today, thisMonth);
  const available = { label: 'Saldo disponível', amount: balance(overview.balanceToday) };
  const projected = { label: 'Saldo previsto do mês', amount: balance(overview.expected) };
  return {
    available,
    projected,
    accessibilityLabel: `Mês até agora. ${available.label}: ${available.amount}. ${projected.label}: ${projected.amount}. Abrir Finanças.`,
  };
}
