// Resumo da fila do banco para os blocos de entrada (Finanças e Hoje). null = sem bloco.
import type { Category } from '@glife/domain/finance';
import { suggestCategory, type BankConnection, type BankImport, type MerchantRule } from '@glife/domain/openfinance';

export interface ReviewSummary {
  count: number;
  /** nome do banco, ou "banco" quando há mais de um conectado */
  bankName: string;
  withSuggestion: number;
  lastSync: string | null;
}

export function reviewSummary(input: {
  pending: readonly BankImport[];
  connections: readonly BankConnection[];
  rules: readonly MerchantRule[];
  categories: readonly Category[];
}): ReviewSummary | null {
  if (input.pending.length === 0) return null;
  const live = input.connections.filter((c) => c.status !== 'disconnected');
  const names = [...new Set(live.map((c) => c.bank_name))];
  const lastSync = live.map((c) => c.last_sync_at).filter((x): x is string => !!x).sort().at(-1) ?? null;
  return {
    count: input.pending.length,
    bankName: names.length === 1 ? names[0]! : 'banco',
    withSuggestion: input.pending.filter((p) => suggestCategory(p, input.rules, input.categories).categoryId !== null).length,
    lastSync,
  };
}
