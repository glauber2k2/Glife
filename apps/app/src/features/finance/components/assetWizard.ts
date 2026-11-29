// Regras puras do assistente "Novo ativo" (protótipo telas-guiadas, tela cadastro-ativo): etapas, total do aporte,
// o que falta em cada etapa, saldo da conta depois do aporte e o primeiro aporte no formato de `createAsset`.
import { ASSET_NAME_MAX, quoteSourceOf, type AssetKind, type AssetOpening } from '@glife/domain/finance';
import { SYMBOL_PATTERNS } from '@glife/domain/quotes';
import type { MarketItem } from '@glife/domain/quotes';

import { formatDateInput, parseDateInput } from '@/shared/lib/calendarInput';

import { parseQuantity } from './investmentFormat';
import { todayIso } from './format';
import { totalAtPrice } from './symbolSearch';

export type AssetStep = 'kind' | 'asset' | 'amount' | 'review' | 'done';
/** buying — "Estou comprando agora" (sai de uma conta) · holding — "Já tenho" (só entra na carteira) */
export type AssetMode = 'buying' | 'holding';

export interface AssetDraft {
  purchaseDateText: string;
  kind: AssetKind | null;
  /** código da cotação (ação/FII na B3, id da moeda no CoinGecko) */
  symbol: string;
  /** nome do ativo escolhido na lista (null: código digitado ou ainda não escolhido) */
  pickedName: string | null;
  /** preço do dia do ativo escolhido, em centavos */
  priceCents: number | null;
  name: string;
  institution: string;
  mode: AssetMode;
  qtyText: string;
  unitPriceCents: number | null;
  investedCents: number | null;
  /** manual, "Já tenho": valor de hoje (opcional) */
  currentCents: number | null;
  accountId: string | null;
}

/** Etapas numeradas na barra (a tela "Pronto" fica fora). */
export const ASSET_STEPS: readonly AssetStep[] = ['kind', 'asset', 'amount', 'review'];

/** Ordem do protótipo: Tesouro, renda fixa, ações, FIIs, cripto, fundos/previdência, poupança, outro. */
export const KIND_ORDER: readonly AssetKind[] = ['treasury', 'fixed_income', 'stocks', 'reits', 'crypto', 'funds', 'savings', 'other'];

export interface KindInfo {
  title: string;
  sub: string;
  /** automáticos: o que se procura ("Qual ação?", "Trocar ação") */
  target?: string;
  /** manuais: exemplo no campo Nome e sugestões de nome */
  placeholder?: string;
  suggestions?: readonly string[];
}

export const KIND_INFO: Record<AssetKind, KindInfo> = {
  treasury: {
    title: 'Tesouro Direto',
    sub: 'Títulos públicos do governo',
    placeholder: 'Ex.: Tesouro Selic 2029',
    suggestions: ['Tesouro Selic 2029', 'Tesouro IPCA+ 2035', 'Tesouro Prefixado 2027'],
  },
  fixed_income: {
    title: 'CDB, LCI ou LCA',
    sub: 'Renda fixa de banco',
    placeholder: 'Ex.: CDB Nubank',
    suggestions: ['CDB Nubank', 'LCI Inter', 'LCA Itaú'],
  },
  stocks: { title: 'Ação', sub: 'Empresas da bolsa (B3)', target: 'ação' },
  reits: { title: 'Fundo imobiliário', sub: 'FIIs da bolsa (B3)', target: 'fundo imobiliário' },
  crypto: { title: 'Cripto', sub: 'Bitcoin, Ethereum e outras', target: 'moeda' },
  funds: {
    title: 'Fundos e previdência',
    sub: 'Multimercado, PGBL ou VGBL',
    placeholder: 'Ex.: Previdência XP',
    suggestions: ['Previdência XP', 'PGBL Itaú', 'Fundo multimercado'],
  },
  savings: {
    title: 'Poupança',
    sub: 'Rende todo mês, sem prazo',
    placeholder: 'Ex.: Poupança Caixa',
    suggestions: ['Poupança Caixa', 'Poupança Itaú', 'Poupança BB'],
  },
  other: {
    title: 'Outro investimento',
    sub: 'Debêntures, CRI, CRA e outros',
    placeholder: 'Ex.: Debênture',
    suggestions: ['Debênture', 'CRI', 'CRA'],
  },
};

export const MIN_NAME = 2;

export function emptyDraft(): AssetDraft {
  return {
    purchaseDateText: formatDateInput(todayIso()),
    kind: null,
    symbol: '',
    pickedName: null,
    priceCents: null,
    name: '',
    institution: '',
    mode: 'buying',
    qtyText: '',
    unitPriceCents: null,
    investedCents: null,
    currentCents: null,
    accountId: null,
  };
}

/** Uma nova classe exige outra escolha, inclusive ação ↔ FII (ambas usam brapi). */
export function changeAssetKind(d: AssetDraft, kind: AssetKind): AssetDraft {
  if (kind === d.kind) return d;
  return { ...emptyDraft(), kind, mode: d.mode, accountId: d.accountId };
}

/** Quantidade e preço pertencem ao papel escolhido, não à próxima busca. */
export function clearPickedAsset(d: AssetDraft): AssetDraft {
  return { ...d, symbol: '', pickedName: null, priceCents: null, name: '', qtyText: '', unitPriceCents: null };
}

export function pickMarketAsset(d: AssetDraft, m: Pick<MarketItem, 'symbol' | 'name' | 'priceE8'>): AssetDraft {
  const priceCents = m.priceE8 !== null ? Math.round(m.priceE8 / 1e6) : null;
  return { ...d, symbol: m.symbol, pickedName: m.name, priceCents, name: m.name.slice(0, ASSET_NAME_MAX), unitPriceCents: priceCents };
}

export function isAuto(kind: AssetKind | null): boolean {
  return kind !== null && quoteSourceOf(kind) !== null;
}

/** Automático: cotas × preço (arredondado ao centavo); manual: valor aplicado. */
export function totalCents(d: AssetDraft): number {
  if (!isAuto(d.kind)) return d.investedCents ?? 0;
  const priceE8 = d.unitPriceCents !== null ? d.unitPriceCents * 1e6 : null;
  return totalAtPrice(parseQuantity(d.qtyText), priceE8) ?? 0;
}

function symbolOk(d: AssetDraft): boolean {
  const source = d.kind ? quoteSourceOf(d.kind) : null;
  return source !== null && SYMBOL_PATTERNS[source].test(d.symbol);
}

const amountOk = (d: AssetDraft) => totalCents(d) > 0;

export function stepReady(step: AssetStep, d: AssetDraft): boolean {
  switch (step) {
    case 'kind':
      return d.kind !== null;
    case 'asset':
      return isAuto(d.kind) ? symbolOk(d) : d.name.trim().length >= MIN_NAME;
    case 'amount':
      return amountOk(d) && parseDateInput(d.purchaseDateText) !== null && (d.mode === 'holding' || d.accountId !== null);
    default:
      return true;
  }
}

/** Reconfere os dados da revisão: uma conta pode sumir pelo sync enquanto a tela está aberta. */
export function incompleteAssetStep(d: AssetDraft, availableAccountIds: readonly string[]): AssetStep | null {
  const checked = d.mode === 'buying' && !availableAccountIds.includes(d.accountId ?? '') ? { ...d, accountId: null } : d;
  return ASSET_STEPS.find((step) => !stepReady(step, checked)) ?? null;
}

/** O que falta para continuar (vazio quando a etapa está completa). */
export function missingMessage(step: AssetStep, d: AssetDraft): string {
  if (stepReady(step, d)) return '';
  switch (step) {
    case 'kind':
      return 'Escolha o tipo para continuar';
    case 'asset':
      return isAuto(d.kind) ? 'Escolha um ativo da lista para continuar' : 'Dê um nome com pelo menos 2 letras';
    case 'amount':
      if (!amountOk(d)) return isAuto(d.kind) ? 'Informe a quantidade e o preço' : 'Informe o valor';
      if (!parseDateInput(d.purchaseDateText)) return 'Informe uma data de compra válida';
      return 'Escolha a conta de onde sai o dinheiro';
    default:
      return '';
  }
}

/** Saldo da conta depois do aporte. */
export function balanceAfter(balanceCents: number, d: AssetDraft): { after: number; negative: boolean } {
  const after = balanceCents - totalCents(d);
  return { after, negative: after < 0 };
}

/** Primeiro aporte no formato de `createAsset`; "Já tenho" não mexe em conta. Sem valor, não há aporte. */
export function firstMovement(d: AssetDraft): (AssetOpening & { accountId: string | null }) | undefined {
  const invested = totalCents(d);
  if (invested <= 0) return undefined;
  const date = parseDateInput(d.purchaseDateText);
  if (!date) throw new RangeError('Informe uma data de compra válida');
  const accountId = d.mode === 'buying' ? d.accountId : null;
  if (isAuto(d.kind)) return { investedCents: invested, quantity: parseQuantity(d.qtyText)!, date, accountId };
  const current = d.mode === 'holding' && d.currentCents !== null && d.currentCents > 0 ? { currentCents: d.currentCents } : {};
  return { investedCents: invested, ...current, date, accountId };
}
