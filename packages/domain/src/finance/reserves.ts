import { z } from 'zod';

import { isoDateSchema } from './calendar.ts';
import { positiveCents } from './model.ts';

const BPS_PER_YEAR = 10_000n;
const MAX_CENTS = BigInt(Number.MAX_SAFE_INTEGER);

/** Estimativa bruta em centavos sobre o saldo atual nos próximos 12 meses. */
export function reserveAnnualEstimate(balanceCents: number, annualRateBps: number): number | null {
  if (!Number.isSafeInteger(balanceCents) || !Number.isSafeInteger(annualRateBps) || annualRateBps < 0) return null;
  if (balanceCents <= 0) return 0;
  const estimate = (BigInt(balanceCents) * BigInt(annualRateBps) + BPS_PER_YEAR / 2n) / BPS_PER_YEAR;
  return estimate <= MAX_CENTS ? Number(estimate) : null;
}

/** Percentual efetivo anual com até duas casas decimais. Vazio deixa a taxa em zero. */
export function parseReserveAnnualRate(text: string): number | null {
  const value = text.trim();
  if (!value) return 0;
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value);
  if (!match) return null;
  const rate = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(rate) ? rate : null;
}

export const reserveMovementSchema = z.object({
  id: z.uuid(),
  kind: z.enum(['deposit', 'withdrawal', 'income']),
  reserveId: z.uuid(),
  accountId: z.uuid().optional(),
  cents: positiveCents,
  date: isoDateSchema.refine((date) => date >= '0001-01-01', 'Data inválida'),
}).refine(({ kind, accountId }) => kind === 'income' ? accountId === undefined : accountId !== undefined);

export type ReserveMovementDraft = z.input<typeof reserveMovementSchema>;
export type ReserveMovementKind = ReserveMovementDraft['kind'];
