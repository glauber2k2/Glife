// Regras puras do formulário "Nova conta" (protótipo v2, `is.novaConta`): nome pronto, o que falta para seguir,
// melhor dia de compra do cartão e as parcelas em andamento que o cartão em uso traz.
import { INSTALLMENTS_MAX } from '@glife/domain/finance';

export type AccountKind = 'checking' | 'savings' | 'cash' | 'credit_card';
/** Nome com pelo menos 2 letras (sem contar espaços nas pontas). */
export function nameReady(name: string): boolean {
  return name.trim().length >= 2;
}

/** Parcelas que ainda vão ser lançadas: da atual até a última de cada parcelamento. */
export function pendingInstallments(parcels: readonly { index: number; count: number }[]): number {
  return parcels.reduce((acc, p) => acc + (p.count - p.index + 1), 0);
}

/** O saldo anterior exclui as parcelas atuais, que são lançadas separadamente pelo domain. */
export function openingInvoiceCents(openCents: number | null, parcels: readonly { cents: number }[]): number {
  return (openCents ?? 0) + parcels.reduce((sum, p) => sum + p.cents, 0);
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

/** Linha do formulário de cartão (protótipo v2): o melhor dia de compra é o próprio fechamento. */
export function bestDayText(closing: number | null, due: number | null): string {
  if (!closing) return 'Informe o fechamento e eu mostro o melhor dia de compra.';
  return `Melhor dia de compra: ${closing}. O que você comprar a partir dele cai na fatura seguinte${due ? `, que vence dia ${due}.` : '.'}`;
}

/** O que impede de seguir no formulário "Nova conta" (null: pode seguir). */
export function newAccountProblem(d: { card: boolean; name: string; closing: number | null; due: number | null; payerId: string | null }): string | null {
  if (!nameReady(d.name)) return 'Dê um nome para a conta';
  if (!d.card) return null;
  if (!d.closing || !d.due) return 'Cartão precisa de fechamento e vencimento';
  if (d.closing > 31 || d.due > 31) return 'Os dias vão de 1 a 31';
  if (!d.payerId) return 'Cadastre antes a conta que paga a fatura';
  return null;
}
