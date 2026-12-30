// A fatia da dieta nos widgets: o plano, os registros recentes e as metas. Pura.
import type { DietSnapshot } from '@glife/domain/diet';
import { addDays, type IsoDate } from '@glife/domain/time';

import type { DietSlice } from '@/shared/widgets';

export function dietSlice({ plan, logs, goals }: DietSnapshot, today: IsoDate): DietSlice {
  const from = addDays(today, -1);
  return {
    plan: plan
      .filter((m) => m.deleted_at === null)
      .map(({ id, name, time, description, weekdays, kcal, protein_g, carbs_g, fat_g }) => ({ id, name, time, description, weekdays, kcal, protein_g, carbs_g, fat_g })),
    logs: logs
      .filter((l) => l.deleted_at === null && l.date >= from)
      .map(({ id, date, time, plan_id, kcal, protein_g, carbs_g, fat_g }) => ({ id, date, time, plan_id, kcal, protein_g, carbs_g, fat_g })),
    goals: { kcal: goals?.kcal_target ?? null, protein: goals?.protein_g_target ?? null, carbs: goals?.carbs_g_target ?? null, fat: goals?.fat_g_target ?? null },
  };
}
