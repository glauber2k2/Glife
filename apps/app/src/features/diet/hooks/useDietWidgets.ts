import { isMealPending } from '@glife/domain/diet';
import { localNow } from '@glife/domain/time';
import { useMemo } from 'react';

import type { DietSlice } from '@/shared/widgets';

import { dietSlice } from '../components/dietWidgets';
import { useDietMaybe } from './DietData';

/** null antes da primeira leitura. */
export function useDietWidgets(): DietSlice | null {
  const data = useDietMaybe()?.data ?? null;
  const today = localNow().date;
  return useMemo(() => (data ? dietSlice(data, today) : null), [data, today]);
}

/** "Já comi": registra a refeição do plano; se já houver registro neste dia, não repete. null sem sessão. */
export function useEatMeal(): ((id: string, date: string, time: string) => Promise<void>) | null {
  const repo = useDietMaybe()?.repo ?? null;
  return useMemo(
    () =>
      repo
        ? async (id, date, time) => {
            const { plan, logs } = await repo.snapshot();
            if (isMealPending(plan, logs, id, date)) await repo.createLog({ date, time, plan_id: id });
          }
        : null,
    [repo],
  );
}
