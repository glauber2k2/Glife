// Textos de Investimentos (pt-BR, sem Intl, como em format.ts): percentuais, quantidade de cotas e hora da cotação.
import { QTY_SCALE, parseTimestamp, type AssetKind } from '@glife/domain/finance';

import { coinTicker } from './symbolSearch';

const MINUS = '−';
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const pad2 = (n: number) => String(n).padStart(2, '0');

function fixed(value: number, decimals: number): string {
  const [int, frac] = Math.abs(value).toFixed(decimals).split('.');
  return frac ? `${group(int!)},${frac}` : group(int!);
}

type CodedAsset = { kind: AssetKind; quote_symbol: string | null };

/** Código que identifica o ativo: "PETR4", "MXRF11", "BTC"; null em renda fixa e afins e em cripto sem sigla conhecida. */
export function assetCode(asset: CodedAsset): string | null {
  if (asset.kind === 'crypto') return coinTicker(asset.quote_symbol) || null;
  if (asset.kind !== 'stocks' && asset.kind !== 'reits') return null;
  return asset.quote_symbol?.trim().toUpperCase() || null;
}

/** Título do ativo nas telas: o código quando houver, senão o nome. */
export const assetTitle = (asset: CodedAsset & { name: string }) => assetCode(asset) ?? asset.name;

/** Nome que acompanha o código (subtítulo, linha de cima); null sem código ou quando o nome é o próprio código. */
export function assetSubName(asset: CodedAsset & { name: string }): string | null {
  const code = assetCode(asset);
  return code && asset.name.trim().toUpperCase() !== code ? asset.name : null;
}

/** "+9,16%" · "−19,69%". */
export const pctSigned = (ratio: number) => `${ratio < 0 ? MINUS : '+'}${fixed(ratio * 100, 2)}%`;

/** "41,2%" (participação no patrimônio). */
export const shareText = (ratio: number) => `${fixed(ratio * 100, 1)}%`;

/** Cotas × 10⁸ → "100", "0,00012345", "1.234.567,5". */
export function quantityText(unitsE8: number): string {
  const int = Math.floor(unitsE8 / QTY_SCALE);
  const frac = String(unitsE8 % QTY_SCALE)
    .padStart(8, '0')
    .replace(/0+$/, '');
  return frac ? `${group(String(int))},${frac}` : group(String(int));
}

/** "30 cotas" · "1 cota" · "0,0123 BTC" */
export function unitsText(unitsE8: number, asset: { kind: AssetKind; quote_symbol: string | null }): string {
  const unit = asset.kind === 'crypto' ? coinTicker(asset.quote_symbol) || 'un.' : unitsE8 === QTY_SCALE ? 'cota' : 'cotas';
  return `${quantityText(unitsE8)} ${unit}`;
}

/** Um ativo do tipo, no singular ("Fundo imobiliário"). */
export const KIND_NAMES: Record<AssetKind, string> = {
  fixed_income: 'Renda fixa',
  treasury: 'Tesouro direto',
  stocks: 'Ação',
  reits: 'Fundo imobiliário',
  funds: 'Fundo',
  savings: 'Poupança',
  crypto: 'Cripto',
  other: 'Outro',
};

/** "do CDB Nubank" · "da LCI Caixa" (nomes que costumam ser femininos; o resto vai com "do") */
export const ofName = (name: string) => `${/^(lci|lca|lf|conta|carteira|caixa|poupança|previdência|reserva|debênture|ação)/i.test(name) ? 'da' : 'do'} ${name}`;

/** "100", "0,5", "1.234,5" ou "0.5" → cotas × 10⁸; vazio, zero, mais de 8 casas ou texto → null. */
export function parseQuantity(text: string): number | null {
  const t = text.trim().replace(/\s/g, '');
  if (!/^[\d.,]+$/.test(t)) return null;
  // Vírgula é o decimal. Sem vírgula, um único ponto também é (teclado do Android só tem "."), exceto no milhar
  // escrito à brasileira: "1.500" = 1500. "0.123" é sempre decimal (milhar não começa com zero).
  let normalized: string;
  if (t.includes(',')) normalized = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d{1,8}$/.test(t) && !/^[1-9]\d{0,2}\.\d{3}$/.test(t)) normalized = t;
  else normalized = t.replace(/\./g, '');
  const m = /^(\d+)(?:\.(\d+))?$/.exec(normalized);
  if (!m) return null;
  const frac = m[2] ?? '';
  if (frac.length > 8) return null;
  const units = Number(m[1]) * QTY_SCALE + Number(frac.padEnd(8, '0') || '0');
  return Number.isSafeInteger(units) && units > 0 ? units : null;
}

/** Horário da cotação no fuso do aparelho: "25/11 às 09:07". */
export function dayTime(timestamp: string): string {
  const d = new Date(parseTimestamp(timestamp));
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)} às ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** "daqui a 12 dias" · "daqui a 2 anos" · "venceu há 9 dias". */
export function maturityText(days: number): string {
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days === -1) return 'venceu ontem';
  if (days < 0) return `venceu há ${-days} dias`;
  if (days < 60) return `daqui a ${days} dias`;
  const years = Math.floor(days / 365);
  if (years > 0) return `daqui a ${years} ${years === 1 ? 'ano' : 'anos'}`;
  return `daqui a ${Math.floor(days / 30)} meses`;
}
