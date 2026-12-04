// Reserva de emergência: quantos meses de gastos cabem no dinheiro guardado que dá para resgatar em até 1 dia.
import { groupOf } from "./allocation.ts";
import { addMonths, monthOf, type IsoDate } from "./calendar.ts";
import { monthBuckets, type ChartEntry } from "./charts.ts";
import { liquidityOf } from "./investmentTerms.ts";
import type { Portfolio } from "./investments.ts";

export const RESERVE_GOAL_MONTHS = 6;
const EXPENSE_MONTHS = 3;

export interface EmergencyReserve {
  total: number;
  /** gasto médio por mês */
  monthly: number;
  /** meses de gastos que a reserva cobre */
  months: number;
  goal: number;
  missing: number;
}

/** Renda fixa de resgate rápido mais `boxes` (caixinhas). Cripto fica de fora: oscila demais. Null sem gastos. */
export function emergencyReserve(p: Portfolio, boxes: number, entries: readonly ChartEntry[], today: IsoDate): EmergencyReserve | null {
  const months = Array.from({ length: EXPENSE_MONTHS }, (_, i) => addMonths(monthOf(today), -1 - i));
  const spent = monthBuckets(entries, months).map((b) => b.expense.confirmed).filter((v) => v > 0);
  if (spent.length === 0) return null;
  const monthly = Math.round(spent.reduce((a, b) => a + b, 0) / spent.length);
  const invested = p.groups
    .flatMap((g) => g.assets)
    .filter(({ asset }) => groupOf(asset.kind) === "fixed_income" && ["same_day", "d1"].includes(liquidityOf(asset) ?? ""))
    .reduce((s, x) => s + x.position.current, 0);
  const total = invested + Math.max(boxes, 0);
  const goal = monthly * RESERVE_GOAL_MONTHS;
  return { total, monthly, months: total / monthly, goal, missing: Math.max(goal - total, 0) };
}
