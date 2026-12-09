// Linha do tempo de Lançamentos e o resumo do Início (protótipo v2, `timeline()`/`lanSummary()`): lançados do mês por
// dia, o marcador de hoje, e os previstos até o fim do mês. Somas de dia ignoram transferências (não são gasto nem
// receita). Regras puras: a tela decide como desenhar cada entrada (`ref`).
import type { IsoDate } from '@glife/domain/finance';

import { dm } from '../components/format';

export interface TimelineEntry<T = unknown> {
  id: string;
  date: IsoDate;
  cents: number;
  transfer: boolean;
  ref: T;
}

export type TimelineBlock<T = unknown> =
  | { kind: 'label'; label: string; sum?: number; planned: boolean }
  | { kind: 'today'; date: IsoDate }
  | { kind: 'empty' }
  | { kind: 'day'; date: IsoDate | 'today'; sum: number; planned: boolean; entries: TimelineEntry<T>[] };

const net = (xs: readonly TimelineEntry[]) => xs.reduce((a, x) => (x.transfer ? a : a + x.cents), 0);

function byDay<T>(xs: readonly TimelineEntry<T>[]): [IsoDate, TimelineEntry<T>[]][] {
  const map = new Map<IsoDate, TimelineEntry<T>[]>();
  for (const x of [...xs].sort((a, b) => a.date.localeCompare(b.date))) {
    const list = map.get(x.date);
    if (list) list.push(x);
    else map.set(x.date, [x]);
  }
  return [...map.entries()];
}

export function buildTimeline<T>(input: {
  done: readonly TimelineEntry<T>[];
  planned: readonly TimelineEntry<T>[];
  today: IsoDate;
  monthEnd: IsoDate;
}): TimelineBlock<T>[] {
  const { today } = input;
  const past = input.done.filter((x) => x.date < today);
  const todays = input.done.filter((x) => x.date === today);
  const future = input.planned.filter((x) => x.date > today);
  const blocks: TimelineBlock<T>[] = [{ kind: 'label', label: 'Lançados', planned: false }];
  for (const [date, entries] of byDay(past)) blocks.push({ kind: 'day', date, sum: net(entries), planned: false, entries });
  blocks.push({ kind: 'today', date: today });
  if (todays.length) blocks.push({ kind: 'day', date: 'today', sum: net(todays), planned: false, entries: [...todays] });
  else blocks.push({ kind: 'empty' });
  blocks.push({ kind: 'label', label: `Previstos até ${dm(input.monthEnd)}`, sum: net(future), planned: true });
  for (const [date, entries] of byDay(future)) blocks.push({ kind: 'day', date, sum: net(entries), planned: true, entries });
  return blocks;
}

export interface HomeSummary<P = unknown> {
  doneNet: number;
  doneCount: number;
  plannedNet: number;
  plannedCount: number;
  next: TimelineEntry<P> | null;
}

/** O cartão Entradas · Saídas do Início: quanto já entrou/saiu no mês, quanto ainda vem e o próximo previsto. */
export function homeSummary<D, P>(input: { done: readonly TimelineEntry<D>[]; planned: readonly TimelineEntry<P>[]; today: IsoDate }): HomeSummary<P> {
  const future = input.planned.filter((x) => x.date > input.today).sort((a, b) => a.date.localeCompare(b.date));
  return {
    doneNet: net(input.done),
    doneCount: input.done.length,
    plannedNet: net(future),
    plannedCount: future.length,
    next: future[0] ?? null,
  };
}

type Signed = { type: 'expense' | 'income' | 'transfer'; amount_cents: number };
const signedCents = (x: Signed) => (x.type === 'income' ? x.amount_cents : x.type === 'expense' ? -x.amount_cents : 0);

/**
 * Lançados (confirmados, vivos) e previstos de um mês, prontos para `buildTimeline`/`homeSummary`. Transferência vale
 * 0 e vem marcada: mexe no saldo das contas, mas não é gasto nem receita.
 */
export function monthEntries<
  T extends Signed & { id: string; date: IsoDate; status: string; deleted_at: string | null },
  P extends Signed & { key: string; date: IsoDate },
>(input: { month: string; transactions: readonly T[]; planned: readonly P[] }): { done: TimelineEntry<T>[]; planned: TimelineEntry<P>[] } {
  const inMonth = (d: IsoDate) => d.slice(0, 7) === input.month;
  return {
    done: input.transactions
      .filter((x) => x.deleted_at === null && x.status === 'confirmed' && inMonth(x.date))
      .map((x) => ({ id: x.id, date: x.date, cents: signedCents(x), transfer: x.type === 'transfer', ref: x })),
    planned: input.planned
      .filter((x) => inMonth(x.date))
      .map((x) => ({ id: x.key, date: x.date, cents: signedCents(x), transfer: x.type === 'transfer', ref: x })),
  };
}

/** Quanto entrou e quanto saiu (positivo), sem transferências. */
export function inOut(xs: readonly TimelineEntry[]): { inflow: number; outflow: number } {
  return xs.reduce((a, x) => (x.transfer ? a : x.cents >= 0 ? { ...a, inflow: a.inflow + x.cents } : { ...a, outflow: a.outflow - x.cents }), { inflow: 0, outflow: 0 });
}
