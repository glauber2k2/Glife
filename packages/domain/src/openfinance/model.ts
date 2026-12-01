// Open Finance (MeuPluggy): conexões com o banco, contas do banco ligadas às do Glife, a fila de movimentações
// importadas e as regras de categoria aprendidas por estabelecimento. Espelha a migração do Open Finance; os
// superRefine repetem os `check` do banco.
import { z } from 'zod';

import { baseEntitySchema, isoDateTime } from '../core/index.ts';
import { isoDateSchema } from '../finance/calendar.ts';
import { INSTALLMENTS_MAX } from '../finance/money.ts';
import { build, issue, patch, positiveCents, singleLine, TX_DESCRIPTION_MAX } from '../finance/model.ts';

export const BANK_PROVIDERS = ['pluggy'] as const;
export const BANK_CONNECTION_STATUSES = ['active', 'error', 'expired', 'disconnected'] as const;
export const BANK_ACCOUNT_KINDS = ['checking', 'savings', 'credit_card'] as const;
export const BANK_IMPORT_STATUSES = ['pending', 'launched', 'discarded', 'auto_paid'] as const;
export const BANK_DIRECTIONS = ['debit', 'credit'] as const;

export type BankConnectionStatus = (typeof BANK_CONNECTION_STATUSES)[number];
export type BankAccountKind = (typeof BANK_ACCOUNT_KINDS)[number];
export type BankImportStatus = (typeof BANK_IMPORT_STATUSES)[number];
export type BankDirection = (typeof BANK_DIRECTIONS)[number];

export const BANK_RAW_MAX = 300;
export const MERCHANT_KEY_MAX = 80;
export const PROVIDER_CATEGORY_MAX = 80;
/** Limite de uso pessoal do MeuPluggy. */
export const PERSONAL_CONNECTIONS_MAX = 5;

const idText = (max: number) => z.string().trim().min(1).max(max);

// ---------- Conexões ----------

const connectionFields = z.object({
  provider: z.enum(BANK_PROVIDERS),
  item_id: idText(120),
  bank_name: singleLine(60).min(1),
  import_from: isoDateSchema,
  status: z.enum(BANK_CONNECTION_STATUSES),
  status_detail: singleLine(200).nullable(),
  consent_expires_at: isoDateTime.nullable(),
  last_sync_at: isoDateTime.nullable(),
});
export const bankConnectionSchema = baseEntitySchema.extend(connectionFields.shape);
export type BankConnection = z.infer<typeof bankConnectionSchema>;
export type BankConnectionDraft = Partial<z.input<typeof connectionFields>> &
  Pick<z.input<typeof connectionFields>, 'item_id' | 'bank_name' | 'import_from'>;
export type BankConnectionPatch = Partial<z.input<typeof connectionFields>>;

const CONNECTION_DEFAULTS = { provider: 'pluggy', status: 'active', status_detail: null, consent_expires_at: null, last_sync_at: null } as const;

export function newBankConnection(draft: BankConnectionDraft, userId: string, clock?: () => Date): BankConnection {
  return build(connectionFields, CONNECTION_DEFAULTS, draft, userId, clock);
}
export function applyBankConnectionPatch(c: BankConnection, changes: BankConnectionPatch, clock?: () => Date): BankConnection {
  return patch(connectionFields, c, changes, clock);
}

// ---------- Contas do banco ligadas ----------

const linkFields = z.object({
  connection_id: z.uuid(),
  provider_account_id: idText(120),
  kind: z.enum(BANK_ACCOUNT_KINDS),
  name: singleLine(80).min(1),
  number_hint: singleLine(8).nullable(),
  account_id: z.uuid().nullable(),
});
export const bankAccountLinkSchema = baseEntitySchema.extend(linkFields.shape);
export type BankAccountLink = z.infer<typeof bankAccountLinkSchema>;
export type BankAccountLinkDraft = Partial<z.input<typeof linkFields>> &
  Pick<z.input<typeof linkFields>, 'connection_id' | 'provider_account_id' | 'kind' | 'name'>;

export function newBankAccountLink(draft: BankAccountLinkDraft, userId: string, clock?: () => Date): BankAccountLink {
  return build(linkFields, { number_hint: null, account_id: null }, draft, userId, clock);
}
export function applyBankAccountLinkPatch(l: BankAccountLink, changes: Partial<z.input<typeof linkFields>>, clock?: () => Date): BankAccountLink {
  return patch(linkFields, l, changes, clock);
}

// ---------- Fila de movimentações importadas ----------

const importFields = z.object({
  connection_id: z.uuid(),
  link_id: z.uuid().nullable(),
  provider_tx_id: idText(120),
  date: isoDateSchema,
  amount_cents: positiveCents,
  direction: z.enum(BANK_DIRECTIONS),
  description_raw: z.string().max(BANK_RAW_MAX),
  merchant_key: z.string().max(MERCHANT_KEY_MAX),
  provider_category: z.string().max(PROVIDER_CATEGORY_MAX).nullable(),
  installment_index: z.number().int().min(1).max(INSTALLMENTS_MAX).nullable(),
  installment_count: z.number().int().min(1).max(INSTALLMENTS_MAX).nullable(),
  status: z.enum(BANK_IMPORT_STATUSES),
  transaction_id: z.uuid().nullable(),
  resolved_at: isoDateTime.nullable(),
  /** o usuário desfez um pago automaticamente: ninguém paga esta sozinho de novo */
  auto_skip: z.boolean(),
});
const importData = importFields.superRefine((i, ctx) => {
  const hasIndex = i.installment_index !== null;
  if (hasIndex !== (i.installment_count !== null)) issue(ctx, 'Parcela precisa do número e do total');
  else if (hasIndex && i.installment_index! > i.installment_count!) issue(ctx, 'Parcela maior que o total');
});
export const bankImportSchema = baseEntitySchema.extend(importFields.shape);
export type BankImport = z.infer<typeof bankImportSchema>;
export type BankImportPatch = Partial<z.input<typeof importFields>>;

/** O que o servidor tira de uma transação da Pluggy (antes de saber a conexão e a conta ligada). */
export type BankImportDraft = Pick<
  BankImport,
  'provider_tx_id' | 'date' | 'amount_cents' | 'direction' | 'description_raw' | 'merchant_key' | 'provider_category' | 'installment_index' | 'installment_count'
> & { provider_account_id: string };

export type NewBankImport = Omit<BankImportDraft, 'provider_account_id'> & Pick<BankImport, 'connection_id' | 'link_id'>;

export function newBankImport(draft: NewBankImport, userId: string, clock?: () => Date): BankImport {
  return build(importData as unknown as z.ZodType<z.infer<typeof importFields>>, { status: 'pending', transaction_id: null, resolved_at: null, auto_skip: false }, draft, userId, clock);
}
export function applyBankImportPatch(i: BankImport, changes: BankImportPatch, clock?: () => Date): BankImport {
  return patch(importData as unknown as z.ZodType<z.infer<typeof importFields>>, i, changes, clock);
}

/**
 * Instante (ms) de um carimbo vindo do servidor (`2026-11-28 10:00:00.123+00`, formato do Postgres pelo sync) ou do
 * app (`2026-11-28T10:00:00.123Z`). Comparar como texto erra porque os formatos diferem. NaN se inválido.
 */
export function instantMs(timestamp: string): number {
  const iso = timestamp.trim().replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1').replace(/([+-]\d{2})$/, '$1:00');
  return new Date(iso).getTime();
}

// ---------- Regras de categoria aprendidas ----------

const ruleFields = z.object({
  merchant_key: z.string().trim().min(1).max(MERCHANT_KEY_MAX),
  category_id: z.uuid().nullable(),
  description: singleLine(TX_DESCRIPTION_MAX),
});
export const merchantRuleSchema = baseEntitySchema.extend(ruleFields.shape);
export type MerchantRule = z.infer<typeof merchantRuleSchema>;
export type MerchantRuleDraft = z.input<typeof ruleFields>;

export function newMerchantRule(draft: MerchantRuleDraft, userId: string, clock?: () => Date): MerchantRule {
  return build(ruleFields, {}, draft, userId, clock);
}
export function applyMerchantRulePatch(r: MerchantRule, changes: Partial<MerchantRuleDraft>, clock?: () => Date): MerchantRule {
  return patch(ruleFields, r, changes, clock);
}
