import { accountBalance } from '@glife/domain/finance';
import { describe, expect, it } from 'vitest';

import { createLocalFinance } from '../src/features/finance/data/localFinanceStore';
import { financeTables } from '../src/features/finance/data/schema';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const USER = '11110000-0000-4000-8000-000000000001';

describe('caixinhas no SQLite local', () => {
  it('persiste a taxa e a marca da caixinha e trata NULL como legado', async () => {
    const db = await createSqliteLocalDb(financeTables);
    const finance = createLocalFinance(db, USER);
    const reserve = await finance.accounts.create({ name: 'Emergência', kind: 'savings', is_reserve: true, annual_rate_bps: 1200 });
    expect(await finance.accounts.get(reserve.id)).toMatchObject({ is_reserve: true, annual_rate_bps: 1200 });

    const old = await finance.accounts.create({ name: 'Poupança', kind: 'savings' });
    await db.execute('UPDATE accounts SET is_reserve = NULL, annual_rate_bps = NULL WHERE id = ?', [old.id]);
    expect(await finance.accounts.get(old.id)).toMatchObject({ is_reserve: false, annual_rate_bps: 0 });
  });

  it('grava uma única transferência quando o mesmo pedido chega duas vezes ao SQLite', async () => {
    const db = await createSqliteLocalDb(financeTables);
    const finance = createLocalFinance(db, USER, () => new Date(2026, 10, 30, 12));
    const bank = await finance.accounts.create({ name: 'Conta', kind: 'checking', initial_balance_cents: 50_000 });
    const reserve = await finance.accounts.create({ name: 'Reserva', kind: 'savings', is_reserve: true });
    const date = '2026-11-30';
    const input = { id: 'deadbeef-0000-4000-8000-000000000001', kind: 'deposit' as const, reserveId: reserve.id, accountId: bank.id, cents: 1000, date };
    const [saved, retry] = await Promise.all([
      finance.transactions.recordReserveMovement(input),
      finance.transactions.recordReserveMovement(input),
    ]);
    const rows = await finance.transactions.listRange({ from: date, to: date });
    expect(rows).toEqual([saved]);
    expect(retry).toEqual(saved);
    expect(accountBalance(bank, rows)).toBe(49_000);
    expect(accountBalance(reserve, rows)).toBe(1000);
  });
});
