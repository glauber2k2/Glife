// Prazos e recebimentos dos investimentos: liquidez (informada ou deduzida do tipo), dinheiro que dá para resgatar
// rápido, vencimentos, proventos e a distribuição da carteira por liquidez e instituição.
import { isAlive } from "../core/index.ts";
import { ALLOCATION_GROUPS, ALLOCATION_LABELS, allocation } from "./allocation.ts";
import { addMonths, monthOf, type IsoDate, type Month } from "./calendar.ts";
import {
  LIQUIDITIES,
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

// ---------- Distribuição ----------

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

export function distribution(p: Portfolio, by: DistributionBy): DistributionSlice[] {
  const slice = (key: string, label: string, total: number) => ({ key, label, total, share: p.total > 0 ? total / p.total : 0 });
  if (by === "class") {
    const totals = allocation(p, null);
    return ALLOCATION_GROUPS.map((g) => slice(g, ALLOCATION_LABELS[g], totals.find((x) => x.group === g)!.total)).filter((x) => x.total > 0);
  }
  if (by === "liquidity") {
    const keys = [...LIQUIDITIES, null];
    return keys
      .map((l) =>
        slice(
          l ?? "unknown",
          l ? LIQUIDITY_LABELS[l] : "Não informada",
          openAssets(p).reduce((s, x) => (liquidityOf(x.asset) === l ? s + x.position.current : s), 0),
        ),
      )
      .filter((x) => x.total > 0);
  }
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
