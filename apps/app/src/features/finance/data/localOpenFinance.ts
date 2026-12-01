// OpenFinanceRepository sobre o banco local (SQLite via PowerSync). SQL sempre parametrizado; tabelas fixas.
import { RepositoryError, nowIso, type LocalDb, type SqlValue } from '@glife/domain/core';
import {
  applyMerchantRulePatch,
  instantMs,
  newMerchantRule,
  type BankAccountLink,
  type BankConnection,
  type BankImport,
  type MerchantRule,
  type OpenFinanceRepository,
} from '@glife/domain/openfinance';

import { openFinanceTables } from './openFinanceSchema';

type OfTable = keyof typeof openFinanceTables;
const columnsOf = (t: OfTable) => ['id', ...openFinanceTables[t].columns.map((c) => c.name)];
const BOOLEAN_COLUMNS = new Set(['auto_skip']);
const nullify = <T>(row: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, BOOLEAN_COLUMNS.has(k) ? v === 1 : (v ?? null)])) as T;

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RepositoryError) throw e;
    throw new RepositoryError('unavailable', { cause: e });
  }
}

export function createLocalOpenFinance(db: LocalDb, userId: string, clock?: () => Date): OpenFinanceRepository {
  const list = async <T>(table: OfTable, where = '', params: SqlValue[] = [], order = 'created_at') =>
    (await db.getAll<Record<string, unknown>>(
      `SELECT ${columnsOf(table).join(', ')} FROM ${table} WHERE user_id = ? AND deleted_at IS NULL${where} ORDER BY ${order}`,
      [userId, ...params],
    )).map((r) => nullify<T>(r));

  async function setImport(id: string, from: 'pending' | 'resolved', values: Pick<BankImport, 'status' | 'transaction_id' | 'resolved_at'>, blockAuto = false) {
    const row = await db.getOptional<{ status: string }>('SELECT status FROM bank_imports WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]);
    if (!row) throw new RepositoryError('not_found');
    if ((from === 'pending') !== (row.status === 'pending')) throw new RepositoryError('conflict');
    if (blockAuto) {
      await db.execute('UPDATE bank_imports SET status = ?, transaction_id = ?, resolved_at = ?, auto_skip = 1, updated_at = ? WHERE id = ?', [
        values.status, values.transaction_id, values.resolved_at, nowIso(clock), id,
      ]);
      return;
    }
    await db.execute('UPDATE bank_imports SET status = ?, transaction_id = ?, resolved_at = ?, updated_at = ? WHERE id = ?', [
      values.status, values.transaction_id, values.resolved_at, nowIso(clock), id,
    ]);
  }

  const WATCH_SQL = `SELECT max(updated_at) AS u, count(*) AS n FROM (
    SELECT updated_at FROM bank_imports WHERE user_id = ? UNION ALL SELECT updated_at FROM bank_connections WHERE user_id = ?
    UNION ALL SELECT updated_at FROM bank_account_links WHERE user_id = ? UNION ALL SELECT updated_at FROM merchant_rules WHERE user_id = ?)`;

  return {
    connections: () => guard(() => list<BankConnection>('bank_connections')),
    links: () => guard(() => list<BankAccountLink>('bank_account_links')),
    pending: () => guard(() => list<BankImport>('bank_imports', " AND status = 'pending'", [], 'date DESC, created_at DESC')),
    // Filtra pelo instante: resolved_at chega em dois formatos (o do app e o do Postgres, pelo sync).
    recentAuto: (sinceIso) =>
      guard(async () => {
        const since = instantMs(sinceIso);
        return (await list<BankImport>('bank_imports', " AND status = 'auto_paid' AND resolved_at IS NOT NULL"))
          .filter((i) => instantMs(i.resolved_at!) >= since)
          .sort((a, b) => instantMs(b.resolved_at!) - instantMs(a.resolved_at!));
      }),
    rules: () => guard(() => list<MerchantRule>('merchant_rules')),
    watch(listener, onError) {
      return db.watch(WATCH_SQL, [userId, userId, userId, userId], () => listener(), onError);
    },
    resolve: (id, status, transactionId) => guard(() => setImport(id, 'pending', { status, transaction_id: transactionId, resolved_at: nowIso(clock) })),
    reopen: (id, opts) => guard(() => setImport(id, 'resolved', { status: 'pending', transaction_id: null, resolved_at: null }, !!opts?.blockAuto)),
    upsertRule: (merchantKey, categoryId, description) =>
      guard(async () => {
        return db.writeTransaction(async (tx) => {
          const found = await tx.getOptional<Record<string, unknown>>(
            `SELECT ${columnsOf('merchant_rules').join(', ')} FROM merchant_rules WHERE user_id = ? AND merchant_key = ? AND deleted_at IS NULL`,
            [userId, merchantKey],
          );
          if (found) {
            const next = applyMerchantRulePatch(nullify<MerchantRule>(found), { category_id: categoryId, description }, clock);
            await tx.execute('UPDATE merchant_rules SET category_id = ?, description = ?, updated_at = ? WHERE id = ?', [next.category_id, next.description, next.updated_at, next.id]);
            return next;
          }
          const rule = newMerchantRule({ merchant_key: merchantKey, category_id: categoryId, description }, userId, clock);
          const cols = columnsOf('merchant_rules');
          await tx.execute(`INSERT INTO merchant_rules (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => ((rule as Record<string, unknown>)[c] ?? null) as SqlValue));
          return rule;
        });
      }),
    removeRule: (id) =>
      guard(async () => {
        const now = nowIso(clock);
        await db.execute('UPDATE merchant_rules SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ?', [now, now, id, userId]);
      }),
    disconnect: (connectionId) =>
      guard(async () => {
        await db.execute("UPDATE bank_connections SET status = 'disconnected', updated_at = ? WHERE id = ? AND user_id = ?", [nowIso(clock), connectionId, userId]);
      }),
  };
}
