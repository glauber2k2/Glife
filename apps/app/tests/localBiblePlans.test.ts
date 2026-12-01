import { planStatus, schedule, type BiblePlansRepository, type PlanWithReads } from '@glife/domain/bible';
import { describe, expect, it } from 'vitest';

import { createLocalPlans } from '../src/features/bible/data/localPlans';
import { bibleTables } from '../src/features/bible/data/schema';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const USER = '11110000-0000-4000-8000-000000000001';
const ID = '22220000-0000-4000-8000-000000000002';
const READ_ID = '22220000-0000-4000-8000-000000000003';
const today = '2026-11-27';
const ranges = [{ from: 'MAT.1', to: 'MRK.3' }, { from: 'GEN.1', to: 'EXO.5' }];

function snapshot(repo: BiblePlansRepository): Promise<PlanWithReads[]> {
  return new Promise((resolve, reject) => {
    const stop = repo.watch((plans) => { stop(); resolve(plans); }, (err) => { stop(); reject(err); });
  });
}

describe('origem do plano no SQLite sincronizado', () => {
  it('preserva a ordem dos trechos e o progresso ao recarregar e editar', async () => {
    const db = await createSqliteLocalDb(bibleTables);
    const repo = createLocalPlans(db, USER);
    const plan = await repo.create({
      name: 'Meu plano', ranges, days: 1, weekdays: [0, 1, 2, 3, 4, 5, 6],
      start_date: today, reminder_time: null, color_hue: 120,
    });
    await repo.markRead(plan.id, ['MRK.3'], today);
    const reopened = createLocalPlans(db, USER);
    await reopened.update(plan.id, { name: 'Minha leitura' });
    const [saved] = await snapshot(reopened);
    expect(saved?.plan).toMatchObject({ name: 'Minha leitura', groups: [], ranges });
    expect(saved?.reads).toEqual([{ ref: 'MRK.3', read_on: today }]);
    const refs = schedule(saved!.plan, today)[0]!.refs;
    expect(refs).toHaveLength(86);
    expect(refs.slice(30, 32)).toEqual(['MRK.3', 'GEN.1']);
    expect(await db.getOptional<{ ranges: string }>('SELECT ranges FROM bible_plans WHERE id = ?', [plan.id]))
      .toEqual({ ranges: JSON.stringify(ranges) });
  });

  it('mantém o plano antigo e suas leituras quando ranges ainda não chegou pelo sync', async () => {
    const db = await createSqliteLocalDb(bibleTables);
    await db.execute(
      `INSERT INTO bible_plans (id, user_id, name, groups, days, weekdays, start_date, color_hue, pauses, created_at, updated_at)
       VALUES (?, ?, 'Apocalipse', '["apoc"]', 22, '[0,1,2,3,4,5,6]', ?, 350, '[]', ?, ?)`,
      [ID, USER, today, today, today],
    );
    await db.execute(
      `INSERT INTO bible_plan_reads (id, user_id, plan_id, ref, read_on, created_at, updated_at)
       VALUES (?, ?, ?, 'REV.1', ?, ?, ?)`,
      [READ_ID, USER, ID, today, today, today],
    );
    const repo = createLocalPlans(db, USER);
    const [legacy] = await snapshot(repo);
    expect(legacy?.plan.ranges).toBeNull();
    expect(planStatus(legacy!.plan, legacy!.reads, today).doneDays).toEqual([1]);
    await repo.update(ID, { name: 'Apocalipse revisto' });
    expect(await db.getOptional<{ groups: string; ranges: string | null }>('SELECT groups, ranges FROM bible_plans WHERE id = ?', [ID]))
      .toEqual({ groups: '["apoc"]', ranges: null });
    const restarted = await repo.restart(ID, today);
    expect(schedule(restarted, today)[0]?.refs).toEqual(['REV.1']);
  });
});
