// Formato da API da Pluggy (somente o que o Glife usa) e a conversão para a fila de importação.
// Tudo que vem de fora passa por Zod; o que não bate vira null (nunca derruba o lote inteiro).
import { z } from 'zod';

import type { IsoDate } from '../finance/calendar.ts';
import { BANK_RAW_MAX, PROVIDER_CATEGORY_MAX, type BankAccountKind, type BankImportDraft } from './model.ts';
import { merchantKey } from './merchant.ts';

const party = z.looseObject({ name: z.string().nullish() }).nullish();

export const pluggyTransactionSchema = z.looseObject({
  id: z.string().min(1).max(120),
  accountId: z.string().min(1).max(120),
  date: z.string().min(10),
  description: z.string(),
  descriptionRaw: z.string().nullish(),
  amount: z.number().finite(),
  type: z.enum(['DEBIT', 'CREDIT']),
  category: z.string().nullish(),
  creditCardMetadata: z.looseObject({ installmentNumber: z.number().int().nullish(), totalInstallments: z.number().int().nullish() }).nullish(),
  paymentData: z.looseObject({ receiver: party, payer: party }).nullish(),
});
export type PluggyTransaction = z.infer<typeof pluggyTransactionSchema>;

export const pluggyAccountSchema = z.looseObject({
  id: z.string().min(1).max(120),
  type: z.enum(['BANK', 'CREDIT']),
  subtype: z.string().nullish(),
  name: z.string().min(1),
  marketingName: z.string().nullish(),
  number: z.string().nullish(),
});

const SP = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Dia da movimentação no fuso de São Paulo (a Pluggy manda em UTC). */
function saoPauloDate(iso: string): IsoDate | null {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso as IsoDate;
  // Meia-noite UTC exata = data sem hora (o banco só informou o dia): converter jogaria para o dia anterior.
  if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.0+)?Z$/.test(iso)) return iso.slice(0, 10) as IsoDate;
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? null : (SP.format(t) as IsoDate);
}

export function mapPluggyTransaction(raw: unknown): BankImportDraft | null {
  const r = pluggyTransactionSchema.safeParse(raw);
  if (!r.success) return null;
  const t = r.data;
  const cents = Math.round(Math.abs(t.amount) * 100);
  const date = saoPauloDate(t.date);
  if (cents <= 0 || !date) return null;
  const text = (t.descriptionRaw?.trim() || t.description.trim()).slice(0, BANK_RAW_MAX);
  const direction = t.type === 'DEBIT' ? 'debit' : 'credit';
  const counterpart = direction === 'debit' ? t.paymentData?.receiver?.name : t.paymentData?.payer?.name;
  const n = t.creditCardMetadata?.installmentNumber ?? null;
  const total = t.creditCardMetadata?.totalInstallments ?? null;
  const parcel = n !== null && total !== null && n >= 1 && total >= n && total <= 120 && total > 1;
  return {
    provider_tx_id: t.id,
    provider_account_id: t.accountId,
    date,
    amount_cents: cents,
    direction,
    description_raw: text,
    merchant_key: merchantKey(text, counterpart),
    provider_category: t.category?.trim().slice(0, PROVIDER_CATEGORY_MAX) || null,
    installment_index: parcel ? n : null,
    installment_count: parcel ? total : null,
  };
}

export interface PluggyAccountInfo {
  provider_account_id: string;
  kind: BankAccountKind;
  name: string;
  number_hint: string | null;
}

export function mapPluggyAccount(raw: unknown): PluggyAccountInfo | null {
  const r = pluggyAccountSchema.safeParse(raw);
  if (!r.success) return null;
  const a = r.data;
  const kind: BankAccountKind = a.type === 'CREDIT' ? 'credit_card' : a.subtype === 'SAVINGS_ACCOUNT' ? 'savings' : 'checking';
  const digits = (a.number ?? '').replace(/\D/g, '');
  return {
    provider_account_id: a.id,
    kind,
    name: (a.marketingName?.trim() || a.name.trim()).slice(0, 80),
    number_hint: digits.length >= 4 ? digits.slice(-4) : null,
  };
}

const pageSchema = z.looseObject({ results: z.array(z.unknown()), next: z.string().nullish() });

export function pluggyPage(raw: unknown): { results: unknown[]; next: string | null } {
  const r = pageSchema.safeParse(raw);
  return r.success ? { results: r.data.results, next: r.data.next ?? null } : { results: [], next: null };
}
