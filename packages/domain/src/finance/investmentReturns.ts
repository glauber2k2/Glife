// Rentabilidade da carteira e de um ativo, sem confundir dinheiro que entrou ou saiu com ganho ou perda, e o CDI no
// mesmo período para comparar. Aporte do dia entra na base do dia; o primeiro valor de um ativo é o ponto de partida.
import { isAlive } from "../core/index.ts";
import type { PricePoint } from "../quotes/index.ts";
import { type IsoDate } from "./calendar.ts";
import { assetDaily, slicePeriod, type Period, type PriceBook } from "./investmentSeries.ts";
import { isAutoQuoted, isPaidDividend, type InvestmentAsset, type InvestmentMovement, type Portfolio } from "./investments.ts";

export interface ReturnPoint {
  date: IsoDate;
  value: number;
  /** ganho acumulado em centavos */
  gain: number;
  /** quanto R$ 1 aplicado no começo vale neste dia */
  factor: number;
}

interface DayFlow {
  date: IsoDate;
  value: number;
  /** dinheiro que entrou (+) ou saiu (−) */
  flow: number;
  /** provento que saiu do ativo para uma conta */
  paid: number;
}

function assetFlows(asset: InvestmentAsset, movements: readonly InvestmentMovement[], prices: readonly PricePoint[], today: IsoDate): DayFlow[] {
  const auto = isAutoQuoted(asset.kind);
  const paid = new Map<IsoDate, number>();
  for (const m of movements)
    if (m.asset_id === asset.id && isAlive(m) && m.kind === "income" && (auto || isPaidDividend(m)))
      paid.set(m.date, (paid.get(m.date) ?? 0) + m.amount_cents);
  return assetDaily(asset, movements, prices, today).map((d, i, all) => ({
    date: d.date,
    value: d.value,
    // Primeiro dia: o valor inteiro é ponto de partida (um ativo cadastrado já com lucro não rende tudo num dia).
    flow: i === 0 ? d.value : d.invested - all[i - 1]!.invested,
    paid: paid.get(d.date) ?? 0,
  }));
}

function accumulate(days: readonly DayFlow[]): ReturnPoint[] {
  let prev = 0;
  let gain = 0;
  let factor = 1;
  return days.map((d) => {
    const dayGain = d.value - d.flow + d.paid - prev;
    const base = prev + Math.max(d.flow, 0);
    if (base > 0) factor *= Math.max(0, 1 + dayGain / base);
    gain += dayGain;
    prev = d.value;
    return { date: d.date, value: d.value, gain, factor };
  });
}

export function assetReturns(asset: InvestmentAsset, movements: readonly InvestmentMovement[], prices: readonly PricePoint[], today: IsoDate): ReturnPoint[] {
  return accumulate(assetFlows(asset, movements, prices, today));
}

export interface PortfolioReturns {
  total: ReturnPoint[];
  byAsset: ReadonlyMap<string, ReturnPoint[]>;
}

/** Carteira e cada ativo num passo só. Encerrados também contam: o passado não muda quando um ativo é resgatado. */
export function portfolioReturns(p: Portfolio, movements: readonly InvestmentMovement[], book: PriceBook, today: IsoDate): PortfolioReturns {
  const days = new Map<IsoDate, DayFlow>();
  const byAsset = new Map<string, ReturnPoint[]>();
  for (const { asset } of [...p.groups.flatMap((g) => g.assets), ...p.closed]) {
    const flows = assetFlows(asset, movements, book.get(asset.id) ?? [], today);
    byAsset.set(asset.id, accumulate(flows));
    for (const d of flows) {
      const t = days.get(d.date) ?? { date: d.date, value: 0, flow: 0, paid: 0 };
      t.value += d.value;
      t.flow += d.flow;
      t.paid += d.paid;
      days.set(d.date, t);
    }
  }
  return { total: accumulate([...days.values()].sort((a, b) => (a.date < b.date ? -1 : 1))), byAsset };
}

export interface PeriodReturns {
  dates: IsoDate[];
  /** fração acumulada desde o primeiro dia da janela (0,1 = 10%) */
  pct: number[];
  /** ganho da janela em centavos */
  gain: number;
}

export function periodReturns(points: readonly ReturnPoint[], period: Period, today: IsoDate): PeriodReturns {
  const s = slicePeriod(points, period, today);
  const first = s[0];
  if (!first) return { dates: [], pct: [], gain: 0 };
  return {
    dates: s.map((p) => p.date),
    pct: s.map((p) => (first.factor > 0 ? p.factor / first.factor - 1 : 0)),
    gain: s.at(-1)!.gain - first.gain,
  };
}

// ---------- CDI ----------

/** Taxa diária do CDI em % (0,05 = 0,05%), só em dias úteis. */
export interface CdiRate {
  date: IsoDate;
  pct: number;
}
/** Feriado emendado ainda cobre; mais que isso, a comparação enganaria. */
const CDI_GAP_DAYS = 10;

/** CDI acumulado em cada data (0 na primeira); null se as taxas não cobrem a janela. */
export function cdiReturns(rates: readonly CdiRate[], dates: readonly IsoDate[]): number[] | null {
  const first = dates[0];
  const end = dates.at(-1);
  const oldest = rates[0];
  const newest = rates.at(-1);
  if (!first || !end || !oldest || !newest) return null;
  const gap = (a: IsoDate, b: IsoDate) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;
  if (gap(first, oldest.date) > CDI_GAP_DAYS || gap(newest.date, end) > CDI_GAP_DAYS) return null;
  let i = rates.findIndex((r) => r.date > first);
  if (i < 0) i = rates.length;
  let factor = 1;
  return dates.map((d) => {
    while (i < rates.length && rates[i]!.date <= d) factor *= 1 + rates[i++]!.pct / 100;
    return factor - 1;
  });
}
