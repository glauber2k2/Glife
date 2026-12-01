// Planos de leitura sobre o banco local. Trechos ausentes ficam nulos para o plano usar os grupos.
import { createBiblePlansRepository, type BiblePlansRepository, type PlanRows } from '@glife/domain/bible';
import type { LocalDb } from '@glife/domain/core';

import { createLocalRowStore } from '@/shared/lib/localRowStore';

import { bibleTables } from './schema';

const { bible_plans, bible_plan_reads } = bibleTables;

export function createLocalPlans(db: LocalDb, userId: string): BiblePlansRepository {
  const store = createLocalRowStore<PlanRows>(db, userId, { bible_plans, bible_plan_reads }, {
    json: ['groups', 'weekdays', 'pauses'],
    nullableJson: ['ranges'],
  });
  return createBiblePlansRepository(store, userId);
}
