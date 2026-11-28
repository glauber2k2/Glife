import type { LocalDb } from '@glife/domain/core';
import { beforeEach, describe, expect, it } from 'vitest';

import { createLocalOpenFinance } from '../src/features/finance/data/localOpenFinance';
import { openFinanceTables } from '../src/features/finance/data/openFinanceSchema';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const U = '00000000-0000-4000-8000-000000000001';
const CONN = '00000000-0000-4000-8000-0000000000c1';
const T = '00000000-0000-4000-8000-0000000000f1';
const CAT = '00000000-0000-4000-8000-0000000000ca';

let db: LocalDb;
let now = new Date('2026-11-28T12:00:00Z');
const clock = () => now;

async function addImport(id: string, date: string, status = 'pending', deleted: string | null = null) {
  await db.execute(
    `INSERT INTO bank_imports (id, user_id, connection_id, link_id, provider_tx_id, date, amount_cents, direction, description_raw, merchant_key,
      provider_category, installment_index, installment_count, status, transaction_id, resolved_at, auto_skip, created_at, updated_at, deleted_at)
     VALUES (?, ?, ?, NULL, ?, ?, 4390, 'debit', 'PAG*JOSE', 'PAG*JOSE', NULL, NULL, NULL, ?, NULL, NULL, 0, ?, ?, ?)`,
    [id, U, CONN, `p-${id}`, date, status, '2026-11-28T10:00:00Z', '2026-11-28T10:00:00Z', deleted],
  );
}
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeEach(async () => {
  db = await createSqliteLocalDb(openFinanceTables);
  now = new Date('2026-11-28T12:00:00Z');
});

describe('repositório local do Open Finance', () => {
  it('pendentes vêm da mais nova para a mais antiga, sem as apagadas nem as resolvidas', async () => {
    await addImport(id(1), '2026-11-26');
    await addImport(id(2), '2026-11-28');
    await addImport(id(3), '2026-11-27', 'launched');
    await addImport(id(4), '2026-11-28', 'pending', '2026-11-28T11:00:00Z');
    const repo = createLocalOpenFinance(db, U, clock);
    expect((await repo.pending()).map((i) => i.id)).toEqual([id(2), id(1)]);
  });

  it('resolve marca status, lançamento e data; reabrir volta a pendente', async () => {
    await addImport(id(1), '2026-11-28');
    const repo = createLocalOpenFinance(db, U, clock);
    await repo.resolve(id(1), 'launched', T);
    expect(await repo.pending()).toEqual([]);
    const row = await db.getOptional<{ status: string; transaction_id: string; resolved_at: string }>('SELECT status, transaction_id, resolved_at FROM bank_imports WHERE id = ?', [id(1)]);
    expect(row).toEqual({ status: 'launched', transaction_id: T, resolved_at: '2026-11-28T12:00:00.000Z' });
    await repo.reopen(id(1));
    expect((await repo.pending()).map((i) => i.id)).toEqual([id(1)]);
  });

  it('reabrir com trava: nenhum aparelho paga sozinho de novo', async () => {
    await addImport(id(1), '2026-11-28');
    const repo = createLocalOpenFinance(db, U, clock);
    expect((await repo.pending())[0]?.auto_skip).toBe(false);
    await repo.resolve(id(1), 'auto_paid', T);
    await repo.reopen(id(1), { blockAuto: true });
    expect((await repo.pending())[0]?.auto_skip).toBe(true);
  });

  it('pagos automaticamente recentes comparam o instante, não o texto (formato do Postgres vindo do sync)', async () => {
    await addImport(id(9), '2026-11-28', 'auto_paid');
    await db.execute("UPDATE bank_imports SET resolved_at = '2026-11-28 10:00:00.123+00' WHERE id = ?", [id(9)]);
    const repo = createLocalOpenFinance(db, U, clock);
    expect((await repo.recentAuto('2026-11-28T09:00:00.000Z')).map((i) => i.id)).toEqual([id(9)]);
    expect(await repo.recentAuto('2026-11-28T11:00:00.000Z')).toEqual([]);
  });

  it('não resolve duas vezes a mesma movimentação', async () => {
    await addImport(id(1), '2026-11-28');
    const repo = createLocalOpenFinance(db, U, clock);
    await repo.resolve(id(1), 'auto_paid', T);
    await expect(repo.resolve(id(1), 'launched', T)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('pagos automaticamente recentes', async () => {
    await addImport(id(1), '2026-11-20');
    await addImport(id(2), '2026-11-27');
    const repo = createLocalOpenFinance(db, U, clock);
    now = new Date('2026-11-20T12:00:00Z');
    await repo.resolve(id(1), 'auto_paid', T);
    now = new Date('2026-11-28T12:00:00Z');
    await repo.resolve(id(2), 'auto_paid', T);
    expect((await repo.recentAuto('2026-11-21T00:00:00Z')).map((i) => i.id)).toEqual([id(2)]);
  });

  it('upsertRule atualiza a regra viva da mesma chave', async () => {
    const repo = createLocalOpenFinance(db, U, clock);
    const a = await repo.upsertRule('UBER', CAT, 'Uber');
    const b = await repo.upsertRule('UBER', null, 'Uber trabalho');
    expect(b.id).toBe(a.id);
    expect(await repo.rules()).toEqual([expect.objectContaining({ merchant_key: 'UBER', category_id: null, description: 'Uber trabalho' })]);
    await repo.removeRule(a.id);
    expect(await repo.rules()).toEqual([]);
  });

  it('desconectar muda o estado da conexão e watch avisa', async () => {
    await db.execute(
      `INSERT INTO bank_connections (id, user_id, provider, item_id, bank_name, import_from, status, status_detail, consent_expires_at, last_sync_at, created_at, updated_at, deleted_at)
       VALUES (?, ?, 'pluggy', 'item-1', 'Nubank', '2026-11-28', 'active', NULL, NULL, NULL, ?, ?, NULL)`,
      [CONN, U, '2026-11-28T10:00:00Z', '2026-11-28T10:00:00Z'],
    );
    const repo = createLocalOpenFinance(db, U, clock);
    let calls = 0;
    const stop = repo.watch(() => { calls += 1; });
    await new Promise((r) => setTimeout(r, 20));
    const before = calls;
    await repo.disconnect(CONN);
    await new Promise((r) => setTimeout(r, 20));
    stop();
    expect((await repo.connections())[0]?.status).toBe('disconnected');
    expect(calls).toBeGreaterThan(before);
  });
});
