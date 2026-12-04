// Conta pura do resumo de Finanças no Início.
import type { FinanceData, IsoDate } from '@glife/domain/finance';

/** Despesas confirmadas da data (ajustes de saldo e transferências não contam). */
export function spentOn(data: Pick<FinanceData, 'transactions'>, day: IsoDate): number {
  return data.transactions
    .filter((t) => t.type === 'expense' && t.status === 'confirmed' && !t.is_adjustment && t.date === day && !t.deleted_at)
    .reduce((sum, t) => sum + t.amount_cents, 0);
}
