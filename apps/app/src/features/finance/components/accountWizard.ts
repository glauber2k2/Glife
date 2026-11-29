// Regras puras do assistente "Nova conta ou cartão" (protótipo telas-guiadas, tela conta-nova): etapas por tipo,
// nome pronto, dias com − e + que dão a volta, linha do tempo da fatura (pelo domain) e parcelas que faltam lançar.
import { INSTALLMENTS_MAX, addDays, currentInvoiceMonth, invoiceDates, type IsoDate } from '@glife/domain/finance';

import { MONTH_NAMES } from './format';

export type AccountKind = 'checking' | 'savings' | 'cash' | 'credit_card';
export type AccountStep = 'kind' | 'name' | 'balance' | 'invoice' | 'inUse' | 'review' | 'done';

const CARD_STEPS: readonly AccountStep[] = ['kind', 'name', 'invoice', 'inUse', 'review'];
const ACCOUNT_STEPS: readonly AccountStep[] = ['kind', 'name', 'balance', 'review'];

/** Etapas numeradas na barra (a tela "Pronto" fica fora): cartão 5, conta 4. */
export function stepsFor(kind: AccountKind): readonly AccountStep[] {
  return kind === 'credit_card' ? CARD_STEPS : ACCOUNT_STEPS;
}

/** Nome com pelo menos 2 letras (sem contar espaços nas pontas). */
export function nameReady(name: string): boolean {
  return name.trim().length >= 2;
}

/** Dia do mês com − e +: depois do 31 vem o 1, antes do 1 vem o 31. */
export function wrapDay(day: number, delta: 1 | -1): number {
  return ((day - 1 + delta + 31) % 31) + 1;
}

/**
 * Próxima fatura a pagar com os dias escolhidos (a mesma que recebe o "Saldo anterior" do cartão em uso):
 * fechamento, vencimento, último dia de compra que ainda entra nela (véspera do fechamento) e o nome do mês da fatura.
 */
export function invoiceTimeline(
  today: IsoDate,
  closing: number,
  due: number,
): { closingDate: string; dueDate: string; lastPurchase: string; monthName: string } {
  const cycle = { closing_day: closing, due_day: due };
  const month = currentInvoiceMonth(today, cycle);
  const { closingDate, dueDate } = invoiceDates(month, cycle);
  return { closingDate, dueDate, lastPurchase: addDays(closingDate, -1), monthName: MONTH_NAMES[Number(month.slice(5, 7)) - 1]! };
}

/** Escolha rápida de nome (só o nome; sem logotipo nem cor). */
export const BANK_SHORTCUTS: readonly string[] = ['Nubank', 'Itaú', 'Inter', 'Mercado Pago', 'Bradesco', 'Caixa', 'Banco do Brasil', 'Santander'];
export const CASH_SHORTCUTS: readonly string[] = ['Carteira', 'Cofrinho', 'Dinheiro em casa'];

/** Parcelas que ainda vão ser lançadas: da atual até a última de cada parcelamento. */
export function pendingInstallments(parcels: readonly { index: number; count: number }[]): number {
  return parcels.reduce((acc, p) => acc + (p.count - p.index + 1), 0);
}

/** O saldo anterior exclui as parcelas atuais, que são lançadas separadamente pelo domain. */
export function openingInvoiceCents(openCents: number | null, parcels: readonly { cents: number }[]): number {
  return (openCents ?? 0) + parcels.reduce((sum, p) => sum + p.cents, 0);
}

const dayNumber = (d: IsoDate) => Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / 86_400_000;

/** Onde fica o fechamento na barra Hoje → Vence (0 a 1). Fatura já fechada fica no começo; vencimento hoje, no fim. */
export function timelineRatio(today: IsoDate, closingDate: IsoDate, dueDate: IsoDate): number {
  const span = dayNumber(dueDate) - dayNumber(today);
  if (span <= 0) return 1;
  return Math.min(1, Math.max(0, (dayNumber(closingDate) - dayNumber(today)) / span));
}

/** O que falta ou está errado no parcelamento em andamento (null: pode incluir). */
export function parcelProblem(p: { description: string; cents: number | null; index: number | null; count: number | null }): string | null {
  if (!p.description.trim()) return 'Diga o que foi comprado';
  if (!p.cents) return 'Informe o valor da parcela';
  if (p.count === null || p.count < 2) return 'O total precisa ser de pelo menos 2 parcelas';
  if (p.count > INSTALLMENTS_MAX) return `O total pode ter no máximo ${INSTALLMENTS_MAX} parcelas`;
  if (p.index === null || p.index < 1 || p.index > p.count) return 'A parcela atual precisa estar entre 1 e o total';
  return null;
}
