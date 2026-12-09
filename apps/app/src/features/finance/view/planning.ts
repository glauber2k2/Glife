// Textos de recorrência e de orçamento (protótipo v2): frequência legível, valor médio por mês e a nota de cada
// categoria do orçamento. Regras puras; a tela só escolhe onde mostrar.
import { addMonths, budgetFor, upcomingDates, type Budget, type Frequency, type IsoDate, type Month, type Recurrence } from '@glife/domain/finance';

import { dm } from '../components/format';

const UNIT: Record<Frequency, [string, string]> = { weekly: ['semana', 'semanas'], monthly: ['mês', 'meses'], yearly: ['ano', 'anos'] };
const SINGLE: Record<Frequency, string> = { weekly: 'Semanal', monthly: 'Mensal', yearly: 'Anual' };

/** "Mensal · dia 10" · "A cada 2 semanas" · "Anual · 15/02". */
export function frequencyText(f: Frequency, n: number, opts: { day?: number; next?: IsoDate } = {}): string {
  const head = n > 1 ? `A cada ${n} ${UNIT[f][1]}` : SINGLE[f];
  if (f === 'monthly' && opts.day) return `${head} · dia ${opts.day}`;
  if (f === 'yearly' && opts.next) return `${head} · ${dm(opts.next)}`;
  return head;
}

/** Média por mês de uma recorrência (semanal ×52/12, anual ÷12), arredondada ao centavo. */
export function perMonth(cents: number, f: Frequency, n: number): number {
  const perYear = { weekly: 52, monthly: 12, yearly: 1 }[f] / Math.max(1, n);
  return Math.round((cents * perYear) / 12);
}

export type BudgetNoteTone = 'secondary' | 'warning' | 'danger';

/** Nota sob a barra da categoria: passou, vai passar com os previstos, previstos e sobra, ou só a sobra. */
export function budgetNote(p: { spent: number; planned: number; limit: number }, fmt: (c: number) => string): { text: string; tone: BudgetNoteTone } {
  const projected = p.spent + p.planned;
  if (p.spent > p.limit) return { text: `Passou ${fmt(p.spent - p.limit)} do limite`, tone: 'danger' };
  if (projected > p.limit) return { text: `Com os previstos passa ${fmt(projected - p.limit)}`, tone: 'warning' };
  if (p.planned > 0) return { text: `${fmt(p.planned)} previstos · sobram ${fmt(p.limit - projected)}`, tone: 'secondary' };
  return { text: `Sobram ${fmt(p.limit - p.spent)}`, tone: 'secondary' };
}

/** "Após N vezes": a data da N-ésima ocorrência a partir de `from` vira o fim da regra (null: N < 1). */
export function endAfterCount(rule: Pick<Recurrence, 'frequency' | 'interval_count' | 'start_date'>, from: IsoDate, n: number): IsoDate | null {
  if (n < 1) return null;
  return upcomingDates({ ...rule, end_date: null }, from, n).at(-1) ?? null;
}

/** "Copiar do mês anterior": o limite que cada categoria tinha no mês anterior, onde este mês está diferente. */
export function budgetsToCopy(categoryIds: readonly string[], month: Month, budgets: readonly Budget[]): { categoryId: string; cents: number }[] {
  const prev = addMonths(month, -1);
  return categoryIds.flatMap((categoryId) => {
    const before = budgetFor(categoryId, prev, budgets);
    if (!before) return [];
    return budgetFor(categoryId, month, budgets) === before ? [] : [{ categoryId, cents: before }];
  });
}
