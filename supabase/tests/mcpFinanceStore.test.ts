import { describe, expect, it, vi } from 'vitest';

import { newAccount, newTransaction } from '../../packages/domain/src/finance/index.ts';
import { createPostgrestFinanceStore } from '../functions/mcp/financeStore.ts';
import { createFakePostgrest } from './support/fakePostgrest.ts';

vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));
vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));
vi.mock('@glife/domain/finance', () => import('../../packages/domain/src/finance/index.ts'));

const USER = '00000000-0000-4000-8000-00000000000a';
const acc = newAccount({ name: 'Conta', kind: 'checking' }, USER);
const other = newAccount({ name: 'Outra', kind: 'checking' }, USER);
const tx = (date: string, cents = 100, account = acc.id) => newTransaction({ type: 'expense', amount_cents: cents, date, account_id: account }, USER);
const ALL = { from: '0001-01-01', to: '9999-12-31' };

describe('FinanceStore sobre o PostgREST', () => {
  it('lê todas as páginas (mais de 1000 lançamentos)', async () => {
    const fake = createFakePostgrest({ transactions: Array.from({ length: 2300 }, () => tx('2026-12-01')) });
    expect(await createPostgrestFinanceStore(fake.db, USER).transactionsInRange(ALL)).toHaveLength(2300);
  });

  it('período e conta (origem ou destino), só do dono e vivos, por data', async () => {
    const mine = [tx('2026-12-03'), tx('2026-12-01'), { ...tx('2026-12-02', 1, other.id), type: 'transfer', to_account_id: acc.id }];
    const noise = [tx('2026-11-30'), tx('2026-12-02', 1, other.id), { ...tx('2026-12-02'), deleted_at: '2026-12-02T00:00:00.000Z' }, { ...tx('2026-12-02'), user_id: other.id }];
    const fake = createFakePostgrest({ transactions: [...mine, ...noise] });
    const got = await createPostgrestFinanceStore(fake.db, USER).transactionsInRange({ from: '2026-12-01', to: '2026-12-31', accountId: acc.id });
    expect(got.map((t) => t.date)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('transação: as leituras veem o que foi acumulado e tudo vai num RPC só, na ordem', async () => {
    const old = tx('2026-12-01');
    const fake = createFakePostgrest({ transactions: [old] });
    const store = createPostgrestFinanceStore(fake.db, USER);
    const fresh = tx('2026-12-02', 200);
    await store.transaction(async (db) => {
      await db.put('transactions', fresh);
      await db.put('transactions', { ...old, deleted_at: '2026-12-05T00:00:00.000Z' });
      expect((await db.get('transactions', fresh.id))?.amount_cents).toBe(200);
      expect((await db.transactionsInRange(ALL)).map((t) => t.id)).toEqual([fresh.id]);
      expect(fake.rpcs).toHaveLength(0);
    });
    expect(fake.rpcs).toHaveLength(1);
    expect(fake.rpcs[0]!.fn).toBe('mcp_put_rows');
    expect(fake.rpcs[0]!.rows.map((r) => r.row.id)).toEqual([fresh.id, old.id]);
  });

  it('transação: erro no meio não grava nada', async () => {
    const fake = createFakePostgrest();
    const store = createPostgrestFinanceStore(fake.db, USER);
    await expect(store.transaction(async (db) => { await db.put('transactions', tx('2026-12-01')); throw new RangeError('x'); })).rejects.toThrow('x');
    expect(fake.rpcs).toHaveLength(0);
  });

  it('transação: não repete leitura da mesma linha', async () => {
    const fake = createFakePostgrest({ accounts: [acc] });
    await createPostgrestFinanceStore(fake.db, USER).transaction(async (db) => {
      for (let i = 0; i < 50; i++) await db.get('accounts', acc.id);
    });
    expect(fake.reads).toEqual(['accounts']);
  });

  it('falha do banco vira unavailable; tabela inesperada vira validation', async () => {
    const fake = createFakePostgrest();
    fake.failNextRpc();
    const store = createPostgrestFinanceStore(fake.db, USER);
    await expect(store.put('transactions', tx('2026-12-01'))).rejects.toMatchObject({ code: 'unavailable' });
    await expect(store.get('notes' as never, acc.id)).rejects.toMatchObject({ code: 'validation' });
  });
});
