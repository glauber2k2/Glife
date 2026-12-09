import { describe, expect, it } from 'vitest';

import { createInMemoryFinance } from '../../testing/financeMemory.ts';
import { occurrenceId } from '../recurrence.ts';

const USER = '11110000-0000-4000-8000-000000000001';
const range = { from: '0001-01-01', to: '9999-12-31' };

describe('excluir recorrência', () => {
  it('apaga a regra e os previstos gravados; confirmados ficam', async () => {
    const finance = createInMemoryFinance(USER, () => new Date(2026, 11, 9, 12));
    const bank = await finance.accounts.create({ name: 'Conta', kind: 'checking' });
    const rule = await finance.recurrences.create({ type: 'expense', amount_cents: 5_000, account_id: bank.id, frequency: 'monthly', start_date: '2026-10-05' });
    const base = { type: 'expense' as const, amount_cents: 5_000, account_id: bank.id, recurrence_id: rule.id };
    const done = await finance.transactions.upsertOccurrence({ ...base, id: occurrenceId(rule.id, '2026-11-05'), date: '2026-11-05', occurrence_date: '2026-11-05', status: 'confirmed' });
    const planned = await finance.transactions.upsertOccurrence({ ...base, id: occurrenceId(rule.id, '2026-12-05'), date: '2026-12-05', occurrence_date: '2026-12-05', status: 'planned' });

    await finance.recurrences.remove(rule.id);

    expect(await finance.recurrences.get(rule.id)).toBeNull();
    expect(await finance.recurrences.listActive('2026-12-09')).toEqual([]);
    const ids = (await finance.transactions.listRange(range)).filter((t) => t.deleted_at === null).map((t) => t.id);
    expect(ids).toContain(done.id);
    expect(ids).not.toContain(planned.id);
  });
});
