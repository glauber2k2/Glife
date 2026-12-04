// Próxima refeição de hoje para a lista "Próximos" do Início, lida do banco local.
import { nextMeal } from '@glife/domain/diet';
import { localNow } from '@glife/domain/time';
import type { ReactNode } from 'react';

import { useDietMaybe } from '../hooks/DietData';

export interface TodayMeal {
  id: string;
  title: string;
  meta: string;
  time: string;
}

/** null sem plano, sem refeição hoje, enquanto lê ou sem sessão. */
export function TodayDietSummary({ children }: { children: (meal: TodayMeal | null) => ReactNode }) {
  const diet = useDietMaybe();
  const now = localNow();
  const next = diet?.data ? nextMeal(diet.data.plan, diet.data.logs, now) : null;
  const meal = next && next.date === now.date ? { id: next.item.id, title: next.item.name, meta: next.item.description ? `Dieta · ${next.item.description}` : 'Dieta', time: next.item.time } : null;
  return <>{children(meal)}</>;
}
