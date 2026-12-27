// FinanceStore (finanças, investimentos e compras) sobre o PostgREST, com o token do próprio usuário (RLS).
// `transaction(fn)` acumula as gravações, as leituras dentro dela já enxergam o acumulado, e no fim tudo segue numa
// chamada só a `public.mcp_put_rows` (grava o lote inteiro ou nada). Erro em `fn` = nada enviado.
import { RepositoryError } from '@glife/domain/core';
import type { FinanceRows, FinanceStore, FinanceStoreReads, FinanceStoreTx, FinanceTable, SmallFinanceTable, Transaction, TransactionRangeQuery } from '@glife/domain/finance';
import type { SupabaseClient } from '@supabase/supabase-js';

import { decode, query, queryAll } from './rowStore.ts';

const TABLES: Record<FinanceTable, true> = {
  accounts: true,
  categories: true,
  transactions: true,
  recurrences: true,
  budgets: true,
  shopping_lists: true,
  shopping_items: true,
  investment_assets: true,
  investment_movements: true,
  investment_targets: true,
};
const UUID = /^[0-9a-f-]{36}$/i;

type Put = { table: FinanceTable; row: FinanceRows[FinanceTable] };

const byKey = (key: 'date' | 'occurrence_date') => (a: Transaction, b: Transaction) => {
  const [x, y] = [a[key] ?? '', b[key] ?? ''];
  return x !== y ? (x < y ? -1 : 1) : a.id < b.id ? -1 : 1;
};
const touches = (t: Transaction, accountId: string) => t.account_id === accountId || t.to_account_id === accountId;

export function createPostgrestFinanceStore(db: SupabaseClient, userId: string): FinanceStore {
  const name = (t: FinanceTable): FinanceTable => {
    if (!Object.hasOwn(TABLES, t)) throw new RepositoryError('validation');
    return t;
  };
  /** O id entra no texto do filtro `or`: só UUID passa. */
  const uuid = (id: string): string => {
    if (!UUID.test(id)) throw new RepositoryError('validation');
    return id;
  };
  const alive = (t: FinanceTable) => db.from(name(t)).select('*').eq('user_id', userId).is('deleted_at', null);
  const withAccount = (id: string) => `account_id.eq.${uuid(id)},to_account_id.eq.${uuid(id)}`;
  const txs = (rows: Record<string, unknown>[]) => rows.map((r) => decode<Transaction>(r));

  const reads: FinanceStoreReads = {
    async get(t, id) {
      const table = name(t);
      const raw = await query(() => db.from(table).select('*').eq('id', id).eq('user_id', userId).maybeSingle());
      return raw ? decode(raw as Record<string, unknown>) : null;
    },
    async listAlive(t) {
      name(t);
      return (await queryAll(() => alive(t))).map((r) => decode(r));
    },
    async transactionsInRange({ from, to, accountId }) {
      const rows = await queryAll(() => {
        const q = alive('transactions').gte('date', from).lte('date', to);
        return accountId ? q.or(withAccount(accountId)) : q;
      });
      return txs(rows).sort(byKey('date'));
    },
    async transactionsByInvoice(cardId, month) {
      return txs(await queryAll(() => alive('transactions').eq('invoice_month', month).or(withAccount(cardId)))).sort(byKey('date'));
    },
    async transactionsForRecurrences(ids) {
      if (!ids.length) return [];
      return txs(await queryAll(() => alive('transactions').in('recurrence_id', [...ids]))).sort(byKey('occurrence_date'));
    },
  };

  const flush = async (puts: readonly Put[]) => {
    if (puts.length) await query(() => db.rpc('mcp_put_rows', { rows: puts }));
  };

  /** Visão da transação: banco (lido uma vez por linha ou lista) com o acumulado por cima. */
  function buffered(puts: Put[]): FinanceStoreTx {
    const rowCache = new Map<string, Promise<unknown>>();
    const cached = <T>(key: string, load: () => Promise<T>): Promise<T> => {
      if (!rowCache.has(key)) rowCache.set(key, load());
      return rowCache.get(key) as Promise<T>;
    };
    const pending = <K extends FinanceTable>(t: K) =>
      new Map(puts.filter((p) => p.table === t).map((p) => [p.row.id, p.row as FinanceRows[K]]));
    const merge = <K extends FinanceTable>(t: K, base: FinanceRows[K][], keep: (row: FinanceRows[K]) => boolean): FinanceRows[K][] => {
      const over = pending(t);
      return structuredClone([...base.filter((r) => !over.has(r.id)), ...[...over.values()].filter((r) => r.deleted_at === null && keep(r))]);
    };
    return {
      async get(t, id) {
        return structuredClone(pending(name(t)).get(id) ?? (await cached(`${t}/${id}`, () => reads.get(t, id)))) as never;
      },
      async listAlive<K extends SmallFinanceTable>(t: K) {
        return merge(t, await cached(`${name(t)}/*`, () => reads.listAlive(t)), () => true);
      },
      async transactionsInRange(q: TransactionRangeQuery) {
        const keep = (t: Transaction) => t.date >= q.from && t.date <= q.to && (!q.accountId || touches(t, q.accountId));
        return merge('transactions', await reads.transactionsInRange(q), keep).sort(byKey('date'));
      },
      async transactionsByInvoice(cardId, month) {
        const keep = (t: Transaction) => t.invoice_month === month && touches(t, cardId);
        return merge('transactions', await reads.transactionsByInvoice(cardId, month), keep).sort(byKey('date'));
      },
      async transactionsForRecurrences(ids) {
        const keep = (t: Transaction) => t.recurrence_id !== null && ids.includes(t.recurrence_id);
        return merge('transactions', await reads.transactionsForRecurrences(ids), keep).sort(byKey('occurrence_date'));
      },
      async put(table, row) {
        puts.push({ table: name(table), row: structuredClone(row) });
      },
    };
  }

  const noWatch = (): never => {
    throw new RepositoryError('unavailable');
  };
  return {
    ...reads,
    put: (table, row) => flush([{ table: name(table), row }]),
    async transaction(fn) {
      const puts: Put[] = [];
      const result = await fn(buffered(puts));
      await flush(puts);
      return result;
    },
    watchTransactions: noWatch,
    watchShopping: noWatch,
    watchInvestments: noWatch,
  };
}
