// Prazo e taxa de um ativo manual (vencimento, taxa e liquidez), como se digita no formulário. Tudo opcional.
import { isAutoQuoted, type AssetKind, type InvestmentAsset, type Liquidity } from '@glife/domain/finance';

import { formatDateInput, parseDateInput } from '@/shared/lib/calendarInput';

export interface AssetTerms {
  rate: string;
  maturity: string;
  liquidity: Liquidity | null;
}
type TermsFields = Pick<InvestmentAsset, 'maturity_date' | 'rate_label' | 'liquidity'>;

export const EMPTY_TERMS: AssetTerms = { rate: '', maturity: '', liquidity: null };

export const termsOfAsset = (a: TermsFields): AssetTerms => ({
  rate: a.rate_label ?? '',
  maturity: a.maturity_date ? formatDateInput(a.maturity_date) : '',
  liquidity: a.liquidity,
});

/** Data pela metade não passa: viraria "sem vencimento" sem avisar. */
export const termsOk = (kind: AssetKind, t: AssetTerms) => isAutoQuoted(kind) || !t.maturity.trim() || parseDateInput(t.maturity) !== null;

export function termsFields(kind: AssetKind, t: AssetTerms): TermsFields {
  if (isAutoQuoted(kind)) return { maturity_date: null, rate_label: null, liquidity: null };
  return { maturity_date: parseDateInput(t.maturity), rate_label: t.rate.trim() || null, liquidity: t.liquidity };
}
