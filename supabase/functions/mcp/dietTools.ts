// Executores da dieta no MCP. Dias da semana vão e voltam como lista (0 = domingo); no banco são bits.
import type { DietGoalsInput, DietRepository, MealLogDraft, MealLogPatch, MealPlanDraft, MealPlanItem, MealPlanPatch } from '@glife/domain/diet';

import { publicRow, renamed, type McpExecutor } from './toolKit.ts';

const toBits = (days: number[]) => days.reduce((bits, d) => bits | (1 << d), 0);
const toDays = (bits: number) => [0, 1, 2, 3, 4, 5, 6].filter((d) => bits & (1 << d));
const publicPlan = (p: MealPlanItem) => ({ ...publicRow(p), weekdays: toDays(p.weekdays) });

function planColumns(input: object): Record<string, unknown> {
  const out = renamed(input, {});
  if (Array.isArray(out.weekdays)) out.weekdays = toBits(out.weekdays as number[]);
  return out;
}

export function createDietMcpTools(diet: DietRepository): Record<string, McpExecutor> {
  return {
    async diet_list(input) {
      const { from, to } = input as { from: string; to: string };
      const { plan, logs, goals } = await diet.snapshot();
      const at = (x: { time: string; id: string }) => `${x.time}${x.id}`;
      return {
        goals: goals && publicRow(goals),
        plan: [...plan].sort((a, b) => at(a).localeCompare(at(b))).map(publicPlan),
        meals: logs
          .filter((l) => l.date >= from && l.date <= to)
          .sort((a, b) => b.date.localeCompare(a.date) || at(a).localeCompare(at(b)))
          .map(publicRow),
      };
    },
    async meal_plan_create(input) {
      return publicPlan(await diet.createPlanItem(planColumns(input as object) as unknown as MealPlanDraft));
    },
    async meal_plan_update(input) {
      const { plan, ...patch } = input as { plan: string };
      return publicPlan(await diet.updatePlanItem(plan, planColumns(patch) as MealPlanPatch));
    },
    async meal_plan_trash(input) {
      await diet.removePlanItem((input as { plan: string }).plan);
      return { ok: true };
    },
    async meal_log_create(input) {
      return publicRow(await diet.createLog(renamed(input as object, { plan: 'plan_id' }) as unknown as MealLogDraft));
    },
    async meal_log_update(input) {
      const { meal, ...patch } = input as { meal: string };
      return publicRow(await diet.updateLog(meal, renamed(patch, { plan: 'plan_id' }) as MealLogPatch));
    },
    async meal_log_trash(input) {
      await diet.removeLog((input as { meal: string }).meal);
      return { ok: true };
    },
    async diet_goals_set(input) {
      return publicRow(await diet.setGoals(renamed(input as object, {}) as DietGoalsInput));
    },
  };
}
