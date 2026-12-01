// Regras puras da fila do banco: sugerir categoria, pré-preencher o Novo lançamento e casar uma movimentação com
// algo já previsto (para marcar como pago sozinho só quando não há dúvida).
import type { IsoDate, Month } from '../finance/calendar.ts';
import type { Category, TxType } from '../finance/model.ts';
import { friendlyName } from './merchant.ts';
import type { BankAccountLink, BankImport, MerchantRule } from './model.ts';

/** Janela, em dias, entre a data prevista e a do banco. */
export const MATCH_WINDOW_DAYS = 5;
/** Diferença de valor (fração) que ainda vira sugestão "Parece …". */
export const SUGGEST_TOLERANCE = 0.1;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Categoria da Pluggy (inglês) → nome de categoria padrão do Glife. */
export const PLUGGY_CATEGORY_HINTS: Readonly<Record<string, string>> = {
  groceries: 'Mercado',
  supermarkets: 'Mercado',
  'food and drinks': 'Restaurantes',
  restaurants: 'Restaurantes',
  'eating out': 'Restaurantes',
  'food delivery': 'Restaurantes',
  'taxi and ride-hailing': 'Transporte',
  transportation: 'Transporte',
  'gas stations': 'Transporte',
  parking: 'Transporte',
  'public transportation': 'Transporte',
  pharmacy: 'Saúde',
  health: 'Saúde',
  healthcare: 'Saúde',
  'gyms and fitness centers': 'Saúde',
  rent: 'Moradia',
  housing: 'Moradia',
  utilities: 'Moradia',
  electricity: 'Moradia',
  water: 'Moradia',
  internet: 'Moradia',
  'telecommunications': 'Moradia',
  'home improvement': 'Casa',
  electronics: 'Casa',
  shopping: 'Compras',
  clothing: 'Compras',
  'online shopping': 'Compras',
  entertainment: 'Lazer',
  leisure: 'Lazer',
  travel: 'Lazer',
  'video streaming': 'Assinaturas',
  'music streaming': 'Assinaturas',
  subscriptions: 'Assinaturas',
  'digital services': 'Assinaturas',
  taxes: 'Impostos',
  salary: 'Salário',
  income: 'Outras receitas',
};

export type CategorySource = 'learned' | 'bank';

function fits(c: Category | undefined, direction: BankImport['direction']): c is Category {
  return !!c && c.deleted_at === null && !c.archived && c.kind === (direction === 'debit' ? 'expense' : 'income');
}

export function suggestCategory(
  imp: Pick<BankImport, 'merchant_key' | 'provider_category' | 'direction'>,
  rules: readonly MerchantRule[],
  categories: readonly Category[],
): { categoryId: string | null; source: CategorySource | null } {
  const rule = rules.find((r) => r.deleted_at === null && r.merchant_key === imp.merchant_key);
  if (rule?.category_id) {
    const c = categories.find((x) => x.id === rule.category_id);
    if (fits(c, imp.direction)) return { categoryId: c.id, source: 'learned' };
  }
  const hint = imp.provider_category ? PLUGGY_CATEGORY_HINTS[plain(imp.provider_category)] : undefined;
  if (hint) {
    const c = categories.find((x) => plain(x.name) === plain(hint) && fits(x, imp.direction));
    if (c) return { categoryId: c.id, source: 'bank' };
  }
  return { categoryId: null, source: null };
}

export interface EntryPrefill {
  type: 'expense' | 'income';
  cents: number;
  description: string;
  categoryId: string | null;
  categorySource: CategorySource | null;
  accountId: string | null;
  date: IsoDate;
  installments: number;
  raw: string;
  merchantKey: string;
}

export function prefillFromImport(
  imp: BankImport,
  link: Pick<BankAccountLink, 'account_id'> | null,
  rules: readonly MerchantRule[],
  categories: readonly Category[],
): EntryPrefill {
  const { categoryId, source } = suggestCategory(imp, rules, categories);
  const rule = rules.find((r) => r.deleted_at === null && r.merchant_key === imp.merchant_key);
  return {
    type: imp.direction === 'debit' ? 'expense' : 'income',
    cents: imp.amount_cents,
    description: rule?.description.trim() || friendlyName(imp.description_raw),
    categoryId,
    categorySource: source,
    accountId: link?.account_id ?? null,
    date: imp.date,
    installments: imp.installment_index === 1 && imp.installment_count ? imp.installment_count : 1,
    raw: imp.description_raw,
    merchantKey: imp.merchant_key,
  };
}

export interface OpenInvoice {
  cardId: string;
  month: Month;
  remaining: number;
  paymentAccountId: string | null;
}

/** O que o casamento precisa de um previsto (o `PlannedItem` de finanças satisfaz). Estrutural de propósito: importar
 *  `finance/overview.ts` puxaria as recorrências (e @noble/hashes) para as Edge Functions. */
export interface PlannedCandidate {
  type: TxType;
  account_id: string;
  to_account_id: string | null;
  amount_cents: number;
  date: IsoDate;
}

export type PlannedMatch<T extends PlannedCandidate = PlannedCandidate> =
  | { kind: 'auto'; item: T }
  | { kind: 'invoice'; cardId: string; month: Month }
  | { kind: 'suggest'; item: T }
  | { kind: 'none' };

const dayNumber = (d: IsoDate) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 86_400_000;

/** Sentido do previsto visto da conta ligada: sai dinheiro (débito) ou entra (crédito)? */
function directionOf(item: PlannedCandidate, accountId: string): BankImport['direction'] | null {
  if (item.type === 'expense') return item.account_id === accountId ? 'debit' : null;
  if (item.type === 'income') return item.account_id === accountId ? 'credit' : null;
  if (item.account_id === accountId) return 'debit';
  if (item.to_account_id === accountId) return 'credit';
  return null;
}

export function matchPlanned<T extends PlannedCandidate>(
  imp: BankImport,
  accountId: string,
  planned: readonly T[],
  invoices: readonly OpenInvoice[],
): PlannedMatch<T> {
  const near = planned.filter(
    (p) => directionOf(p, accountId) === imp.direction && Math.abs(dayNumber(p.date) - dayNumber(imp.date)) <= MATCH_WINDOW_DAYS,
  );
  const exact = near.filter((p) => p.amount_cents === imp.amount_cents);
  if (exact.length === 1) return { kind: 'auto', item: exact[0]! };
  if (exact.length > 1) return { kind: 'suggest', item: closest(exact, imp.date) };

  if (imp.direction === 'debit') {
    const inv = invoices.filter((i) => i.paymentAccountId === accountId && i.remaining > 0 && i.remaining === imp.amount_cents);
    if (inv.length === 1) return { kind: 'invoice', cardId: inv[0]!.cardId, month: inv[0]!.month };
  }

  const close = near.filter((p) => Math.abs(p.amount_cents - imp.amount_cents) <= p.amount_cents * SUGGEST_TOLERANCE);
  if (close.length === 1) return { kind: 'suggest', item: close[0]! };
  return { kind: 'none' };
}

function closest<T extends PlannedCandidate>(items: readonly T[], date: IsoDate): T {
  return [...items].sort((a, b) => Math.abs(dayNumber(a.date) - dayNumber(date)) - Math.abs(dayNumber(b.date) - dayNumber(date)))[0]!;
}

/** O que se precisa de um lançamento para reconhecer uma parcela (o `Transaction` de finanças satisfaz). */
export interface InstallmentRow {
  id: string;
  account_id: string;
  installment_index: number | null;
  installment_count: number | null;
  amount_cents: number;
  deleted_at: string | null;
}

/**
 * Parcela 2 de N em diante: quem lançou a 1ª com N parcelas já tem as outras no cartão. Acha a parcela já lançada
 * (mesma conta, mesmo número e total, valor com até 1 centavo de arredondamento) para não lançar de novo. Só com uma.
 */
export function findExistingInstallment<T extends InstallmentRow>(imp: BankImport, accountId: string, txs: readonly T[]): T | null {
  if (!imp.installment_index || imp.installment_index < 2 || !imp.installment_count) return null;
  const found = txs.filter(
    (t) =>
      t.deleted_at === null &&
      t.account_id === accountId &&
      t.installment_index === imp.installment_index &&
      t.installment_count === imp.installment_count &&
      Math.abs(t.amount_cents - imp.amount_cents) <= 1,
  );
  return found.length === 1 ? found[0]! : null;
}
