// Prazos e recebimentos dos investimentos: liquidez (informada ou deduzida do tipo), dinheiro que dá para resgatar
// rápido, vencimentos, proventos e a distribuição da carteira por liquidez e instituição.
import { isAlive } from "../core/index.ts";
import { ALLOCATION_LABELS, allocation } from "./allocation.ts";
import { addMonths, dateInMonth, monthOf, type IsoDate, type Month } from "./calendar.ts";
import {
  assetPosition,
  chronological,
  isAutoQuoted,
  isPaidDividend,
  type AssetKind,
  type InvestmentAsset,
  type InvestmentMovement,
  type Liquidity,
  type Portfolio,
  type PositionedAsset,
} from "./investments.ts";

export const LIQUIDITY_LABELS: Record<Liquidity, string> = {
  same_day: "No mesmo dia",
  d1: "Em 1 dia útil",
  d2: "Em 2 dias úteis",
  d30: "Em até 30 dias",
  maturity: "Só no vencimento",
};

/** Prazo conhecido pelo tipo. CDB, fundos e outros dependem do produto: só o usuário sabe. */
const DEFAULT_LIQUIDITY: Partial<Record<AssetKind, Liquidity>> = {
  stocks: "d2",
  reits: "d2",
  crypto: "same_day",
  savings: "same_day",
  treasury: "d1",
};

export const liquidityOf = (a: Pick<InvestmentAsset, "kind" | "liquidity">): Liquidity | null =>
  a.liquidity ?? DEFAULT_LIQUIDITY[a.kind] ?? null;

const openAssets = (p: Portfolio): PositionedAsset[] => p.groups.flatMap((g) => g.assets);

/** Quanto dá para resgatar em até 1 dia útil. */
export function quickCash(p: Portfolio): number {
  return openAssets(p).reduce((s, x) => {
    const l = liquidityOf(x.asset);
    return l === "same_day" || l === "d1" ? s + x.position.current : s;
  }, 0);
}

export interface Maturity {
  asset: InvestmentAsset;
  date: IsoDate;
  /** dias até o vencimento; negativo = já venceu e continua aberto */
  days: number;
  value: number;
}

export function upcomingMaturities(p: Portfolio, today: IsoDate): Maturity[] {
  const ms = (d: IsoDate) => Date.parse(`${d}T00:00:00Z`);
  return openAssets(p)
    .flatMap(({ asset, position }) =>
      asset.maturity_date
        ? [{ asset, date: asset.maturity_date, days: Math.round((ms(asset.maturity_date) - ms(today)) / 86_400_000), value: position.current }]
        : [],
    )
    .sort((a, b) => a.days - b.days || a.asset.name.localeCompare(b.asset.name, "pt-BR"));
}

// ---------- Proventos ----------

/** Dinheiro que o ativo pagou: dividendos, JCP e rendimentos de FII. O que ficou dentro do CDB é valorização. */
const isDividendOf = (a: InvestmentAsset, m: InvestmentMovement) =>
  m.asset_id === a.id && isAlive(m) && m.kind === "income" && (isAutoQuoted(a.kind) || isPaidDividend(m));

/** Soma dos proventos depois de `after`, até hoje. */
export function dividendsSince(assets: readonly InvestmentAsset[], movements: readonly InvestmentMovement[], after: IsoDate, today: IsoDate): number {
  return assets.reduce(
    (sum, a) => sum + movements.reduce((s, m) => (isDividendOf(a, m) && m.date > after && m.date <= today ? s + m.amount_cents : s), 0),
    0,
  );
}

/** Proventos dos últimos 12 meses, do mais antigo ao mês atual. */
export function dividendMonths(asset: InvestmentAsset, movements: readonly InvestmentMovement[], today: IsoDate): { month: Month; total: number }[] {
  const mine = movements.filter((m) => isDividendOf(asset, m) && m.date <= today);
  return Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(monthOf(today), i - 11);
    return { month, total: mine.reduce((s, m) => (monthOf(m.date) === month ? s + m.amount_cents : s), 0) };
  });
}

export interface ExpectedDividend {
  date: IsoDate;
  amount: number;
  /** cotas × 10⁸ de hoje */
  units: number;
}

/**
 * Próximo provento estimado pelo histórico do próprio usuário: repete o intervalo entre os dois últimos meses pagos e o
 * valor por cota do último. Sem dois meses pagos, ou se a data estimada já passou, não há previsão.
 */
export function expectedDividend(asset: InvestmentAsset, movements: readonly InvestmentMovement[], today: IsoDate): ExpectedDividend | null {
  const paid = movements.filter((m) => isDividendOf(asset, m) && m.amount_cents > 0 && m.date <= today).sort(chronological);
  const last = paid.at(-1);
  const before = last && paid.filter((m) => monthOf(m.date) < monthOf(last.date)).at(-1);
  if (!last || !before) return null;
  const index = (d: IsoDate) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
  const date = dateInMonth(addMonths(monthOf(last.date), index(last.date) - index(before.date)), Number(last.date.slice(8, 10)));
  if (date < today) return null;
  const units = assetPosition(asset, movements, today).units ?? 0;
  const unitsThen = assetPosition(asset, movements.filter((m) => m.date <= last.date), last.date).units ?? 0;
  if (units <= 0 || unitsThen <= 0) return null;
  const paidThen = paid.filter((m) => m.date === last.date).reduce((s, m) => s + m.amount_cents, 0);
  return { date, amount: Math.round((paidThen * units) / unitsThen), units };
}

// ---------- Distribuição ----------

// ---------- Renda fixa: tipo, garantia e imposto ----------

export interface FixedIncomeFacts {
  type: string | null;
  guarantee: string | null;
  tax: string | null;
}

/** Imposto de renda regressivo: [até quantos dias, alíquota em %]. */
const TAX_STEPS: readonly (readonly [days: number, rate: number])[] = [
  [180, 22.5],
  [360, 20],
  [720, 17.5],
  [Infinity, 15],
];
const taxRate = (from: IsoDate, today: IsoDate) => {
  const days = Math.round((Date.parse(today) - Date.parse(from)) / 86_400_000);
  return TAX_STEPS.find(([max]) => days <= max)![1];
};

function regressiveTax(asset: InvestmentAsset, movements: readonly InvestmentMovement[], today: IsoDate): string | null {
  const dates = movements.filter((m) => isAlive(m) && m.asset_id === asset.id && m.kind === "contribution" && m.date <= today).map((m) => m.date).sort();
  if (!dates.length) return null;
  const text = (n: number) => `${String(n).replace(".", ",")}%`;
  const [low, high] = [taxRate(dates[0]!, today), taxRate(dates.at(-1)!, today)];
  return low === high ? `Regressivo · hoje ${text(low)}` : `Regressivo · ${text(low)} a ${text(high)}`;
}

const indexer = (rate: string | null) => (!rate ? "" : /IPCA|IGP/i.test(rate) ? " de inflação" : /CDI|Selic/i.test(rate) ? " pós-fixado" : " prefixado");

/** O que dá para afirmar pelo nome do papel ("CDB Nubank", "LCI…", "Tesouro Selic 2029"); sem reconhecer, tudo null. */
export function fixedIncomeFacts(asset: InvestmentAsset, movements: readonly InvestmentMovement[], today: IsoDate): FixedIncomeFacts {
  if (asset.kind === "treasury")
    return { type: asset.name.replace(/\s*\d{4}$/, ""), guarantee: "Tesouro Nacional", tax: regressiveTax(asset, movements, today) };
  const paper = asset.kind === "fixed_income" ? /^(CDB|RDB|LCI|LCA)\b/i.exec(asset.name)?.[1]?.toUpperCase() : undefined;
  if (!paper) return { type: null, guarantee: null, tax: null };
  const exempt = paper === "LCI" || paper === "LCA";
  return { type: exempt ? paper : `${paper}${indexer(asset.rate_label)}`, guarantee: "FGC até R$ 250 mil", tax: exempt ? "Isento" : regressiveTax(asset, movements, today) };
}

export type DistributionBy = "class" | "liquidity" | "institution";
export interface DistributionSlice {
  key: string;
  label: string;
  total: number;
  /** fração do patrimônio (0–1) */
  share: number;
}
/** Mais fatias que isso não se distinguem na rosca: as menores viram "Outras". */
const MAX_SLICES = 6;

const LIQUIDITY_BANDS = [
  { key: "d1", label: "Em até 1 dia", of: ["same_day", "d1"] },
  { key: "d2", label: "Em até 2 dias", of: ["d2"] },
  { key: "long", label: "Longo prazo", of: ["d30", "maturity"] },
  { key: "unknown", label: "Não informada", of: [null] },
] as const;

export function distribution(p: Portfolio, by: DistributionBy): DistributionSlice[] {
  const slice = (key: string, label: string, total: number) => ({ key, label, total, share: p.total > 0 ? total / p.total : 0 });
  if (by === "class")
    return allocation(p, null)
      .map((x) => slice(x.group, x.group === "reits" ? "Fundos imobiliários" : ALLOCATION_LABELS[x.group], x.total))
      .filter((x) => x.total > 0)
      .sort((x, y) => y.total - x.total);
  if (by === "liquidity")
    return LIQUIDITY_BANDS.map((b) =>
      slice(
        b.key,
        b.label,
        openAssets(p).reduce((s, x) => ((b.of as readonly (Liquidity | null)[]).includes(liquidityOf(x.asset)) ? s + x.position.current : s), 0),
      ),
    ).filter((x) => x.total > 0);
  const groups = new Map<string, { label: string; total: number }>();
  for (const { asset, position } of openAssets(p)) {
    const name = asset.institution.trim();
    const key = name.toLocaleLowerCase("pt-BR");
    const g = groups.get(key) ?? { label: name || "Não informada", total: 0 };
    g.total += position.current;
    groups.set(key, g);
  }
  const all = [...groups].map(([key, g]) => slice(key || "unknown", g.label, g.total)).filter((x) => x.total > 0).sort((a, b) => b.total - a.total);
  if (all.length <= MAX_SLICES) return all;
  const rest = all.slice(MAX_SLICES - 1).reduce((s, x) => s + x.total, 0);
  return [...all.slice(0, MAX_SLICES - 1), slice("rest", "Outras", rest)];
}
