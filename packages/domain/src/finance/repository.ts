// Repositórios de finanças. As regras entre tabelas (conta existe, categoria combina, cartão tem conta pagadora,
// ocorrência com id determinístico, orçamento único) ficam aqui, uma vez só; cada plataforma implementa apenas o
// `FinanceStore` (guardar e ler linhas): memória em `@glife/domain/testing`, SQLite em `features/finance/data`.
//
// Regras comuns (iguais às de notas): o dono é sempre o da sessão; leituras ignoram excluídos; registro de outro
// dono = inexistente; erros são sempre RepositoryError.
import {
  RepositoryError,
  isRepositoryError,
  nowIso,
  parseOrThrow,
  softDelete,
  restore as restoreEntity,
  type ErrorListener,
  type Listener,
  type Unsubscribe,
} from '../core/index.ts';
import type { InvestmentTargetsRow } from './allocation.ts';
import { localDateOf, type IsoDate, type Month } from './calendar.ts';
import { ADJUSTMENT_DESCRIPTION, balanceAdjustment } from './adjustment.ts';
import { accountBalance } from './ledger.ts';
import { invoiceMonthFor } from './invoice.ts';
import {
  applyAccountPatch,
  applyCategoryPatch,
  applyRecurrencePatch,
  applyTransactionPatch,
  checkCategoryFits,
  newAccount,
  newBudget,
  newCategory,
  newRecurrence,
  newTransaction,
  type Account,
  type AccountDraft,
  type AccountPatch,
  type Budget,
  type Category,
  type CategoryDraft,
  type CategoryKind,
  type CategoryPatch,
  type Recurrence,
  type RecurrenceDraft,
  type RecurrencePatch,
  type Transaction,
  type TransactionDraft,
  type TransactionPatch,
} from './model.ts';
import { budgetId, defaultCategoryId, occurrenceId, splitRecurrence } from './recurrence.ts';
import { reserveMovementSchema, type ReserveMovementDraft } from './reserves.ts';
import type { ShoppingItem, ShoppingList } from './shopping.ts';
import { createShoppingRepository, type ShoppingRepository } from './shoppingRepository.ts';
import { accountFlows, type InvestmentAsset, type InvestmentMovement } from './investments.ts';
import { createInvestmentsRepository, type InvestmentsRepository } from './investmentsRepository.ts';

// ---------- Interfaces usadas pelas telas ----------

export interface AccountsRepository {
  /** Por nome. Arquivadas só com `includeArchived`. */
  list(query?: { includeArchived?: boolean }): Promise<Account[]>;
  get(id: string): Promise<Account | null>;
  /** Cartão: a conta pagadora precisa existir e não ser cartão (`validation`). */
  create(draft: AccountDraft): Promise<Account>;
  update(id: string, patch: AccountPatch): Promise<Account>;
  archive(id: string): Promise<Account>;
  unarchive(id: string): Promise<Account>;
  /** Define `sort_order` = posição em `ids`, tudo ou nada. Id inexistente = `not_found`; repetido = `validation`. */
  reorder(ids: readonly string[]): Promise<void>;
  /**
   * Exclusão lógica da conta com os lançamentos (de e para ela) e as recorrências dela, juntos. Conta que paga a
   * fatura de um cartão ativo é recusada (`conflict`): exclua ou troque antes o cartão.
   * Caixinha com saldo ou histórico é recusada para preservar a movimentação.
   */
  remove(id: string): Promise<void>;
  /** Quanto some junto ao excluir (para a confirmação). */
  removalImpact(id: string): Promise<{ transactions: number; recurrences: number; paysCards: Account[] }>;
}

export interface CategoriesRepository {
  list(query?: { kind?: CategoryKind; includeArchived?: boolean }): Promise<Category[]>;
  get(id: string): Promise<Category | null>;
  create(draft: CategoryDraft): Promise<Category>;
  /**
   * Cria a categoria e o orçamento dela a partir de `budget.month`, juntos (tudo ou nada). `null` ou valor 0 = sem
   * orçamento. Orçamento em categoria de receita ou valor inválido recusa tudo (`validation`): a categoria não fica.
   */
  createWithBudget(draft: CategoryDraft, budget: { month: Month; amount_cents: number } | null): Promise<Category>;
  update(id: string, patch: CategoryPatch): Promise<Category>;
  archive(id: string): Promise<Category>;
  unarchive(id: string): Promise<Category>;
  /** Define `sort_order` = posição em `ids`, tudo ou nada. Id inexistente = `not_found`; repetido = `validation`. */
  reorder(ids: readonly string[]): Promise<void>;
  /**
   * Garante as categorias padrão, cada uma com id fixo por dono e `key`. Nunca recria uma que já existiu (mesmo
   * excluída ou editada): a pessoa manda nas próprias categorias. Devolve as que foram criadas agora.
   */
  ensureDefaults(defaults: readonly (CategoryDraft & { key: string })[]): Promise<Category[]>;
}

export interface TransactionRangeQuery {
  from: IsoDate;
  to: IsoDate;
  accountId?: string;
}

/** Rascunho que pode trazer o id já decidido (parcelas apontam para a primeira; ocorrências têm id fixo). */
export type TransactionInput = TransactionDraft & { id?: string };

export interface TransactionsRepository {
  get(id: string): Promise<Transaction | null>;
  /** Por data e id, inclusive nas duas pontas; `accountId` pega origem ou destino. */
  listRange(query: TransactionRangeQuery): Promise<Transaction[]>;
  /** Compras, estornos e pagamentos de uma fatura do cartão. */
  listByInvoice(cardId: string, month: Month): Promise<Transaction[]>;
  /** Ocorrências gravadas das regras (pela regra, não pela data): é o `materialized` de `expandRecurrence`. */
  listForRecurrences(recurrenceIds: readonly string[]): Promise<Transaction[]>;
  watchRange(query: TransactionRangeQuery, listener: Listener<Transaction[]>, onError?: ErrorListener): Unsubscribe;
  /**
   * Compra/estorno no cartão sem `invoice_month` ganha o mês da fatura pela data. Pagamento de fatura (transferência
   * para cartão) exige `invoice_month` (use `suggestInvoiceToPay`).
   */
  create(input: TransactionInput): Promise<Transaction>;
  /** Tudo ou nada. */
  createMany(inputs: readonly TransactionInput[]): Promise<Transaction[]>;
  /** Guarda, resgata ou registra rendimento em uma caixinha. Repetir o mesmo pedido com o mesmo id é seguro. */
  recordReserveMovement(input: ReserveMovementDraft): Promise<Transaction>;
  update(id: string, patch: TransactionPatch): Promise<Transaction>;
  /**
   * Ajuste de saldo: leva o saldo da conta ao `bankCents` com um lançamento confirmado `is_adjustment` (receita ou
   * despesa, sem categoria). `null` se a diferença é zero. Cartão é recusado (`validation`).
   */
  adjustBalance(accountId: string, bankCents: number, date: IsoDate): Promise<Transaction | null>;
  confirm(id: string, changes?: { amount_cents?: number; date?: IsoDate }): Promise<Transaction>;
  skip(id: string): Promise<Transaction>;
  /** Grava a ocorrência de uma regra pelo id determinístico; se já existe (mesmo excluída), substitui. */
  upsertOccurrence(input: TransactionDraft & { id: string }): Promise<Transaction>;
  remove(id: string): Promise<void>;
  /** Exclui várias juntas (ex.: todas as parcelas de uma compra); tudo ou nada. */
  removeMany(ids: readonly string[]): Promise<void>;
  restore(id: string): Promise<Transaction>;
  /** Desfaz `removeMany`. */
  restoreMany(ids: readonly string[]): Promise<void>;
}

export interface RecurrencesRepository {
  /** Regras sem fim ou que terminam em `on` ou depois. */
  listActive(on: IsoDate): Promise<Recurrence[]>;
  get(id: string): Promise<Recurrence | null>;
  create(draft: RecurrenceDraft): Promise<Recurrence>;
  /** Edição no lugar (para mudanças desde o início da regra). */
  update(id: string, patch: RecurrencePatch): Promise<Recurrence>;
  end(id: string, endDate: IsoDate): Promise<Recurrence>;
  /** "Este e os próximos": encerra na véspera de `from` e cria a nova regra, juntas. */
  split(id: string, from: IsoDate, changes: Partial<RecurrenceDraft>): Promise<{ ended: Recurrence; next: Recurrence }>;
  /** Exclui a regra (vai para a lixeira) e os previstos gravados dela; o que já foi confirmado ou pulado fica. */
  remove(id: string): Promise<void>;
}

export interface BudgetsRepository {
  list(): Promise<Budget[]>;
  /** Um por categoria de despesa e mês: substitui o valor se já existir. 0 = sem orçamento desse mês em diante. */
  set(categoryId: string, startsMonth: Month, amountCents: number): Promise<Budget>;
  remove(id: string): Promise<void>;
}

export interface FinanceRepositories {
  accounts: AccountsRepository;
  categories: CategoriesRepository;
  transactions: TransactionsRepository;
  recurrences: RecurrencesRepository;
  budgets: BudgetsRepository;
  shopping: ShoppingRepository;
  investments: InvestmentsRepository;
}

// ---------- Armazenamento (o que cada plataforma implementa) ----------

export interface FinanceRows {
  accounts: Account;
  categories: Category;
  transactions: Transaction;
  recurrences: Recurrence;
  budgets: Budget;
  shopping_lists: ShoppingList;
  shopping_items: ShoppingItem;
  investment_assets: InvestmentAsset;
  investment_movements: InvestmentMovement;
  investment_targets: InvestmentTargetsRow;
}
export type FinanceTable = keyof FinanceRows;
export type SmallFinanceTable = Exclude<FinanceTable, 'transactions'>;

export interface FinanceStoreReads {
  /** Linha do dono da sessão, inclusive excluída; de outro dono ou inexistente = null. */
  get<K extends FinanceTable>(table: K, id: string): Promise<FinanceRows[K] | null>;
  /** Linhas não excluídas do dono (tabelas pequenas). */
  listAlive<K extends SmallFinanceTable>(table: K): Promise<FinanceRows[K][]>;
  /** Transações não excluídas no período, por `date` e `id`. */
  transactionsInRange(query: TransactionRangeQuery): Promise<Transaction[]>;
  /** Transações não excluídas da fatura: do cartão ou para o cartão, com aquele `invoice_month`. */
  transactionsByInvoice(cardId: string, month: Month): Promise<Transaction[]>;
  /** Transações não excluídas ligadas a estas regras, por `occurrence_date` e `id`. */
  transactionsForRecurrences(recurrenceIds: readonly string[]): Promise<Transaction[]>;
}

export interface FinanceStoreTx extends FinanceStoreReads {
  /** Insere ou substitui pela chave `id`. */
  put<K extends FinanceTable>(table: K, row: FinanceRows[K]): Promise<void>;
}

export interface FinanceStore extends FinanceStoreTx {
  /** Tudo dentro de `fn` grava junto ou nada grava. */
  transaction<R>(fn: (tx: FinanceStoreTx) => Promise<R>): Promise<R>;
  watchTransactions(query: TransactionRangeQuery, onRows: (rows: Transaction[]) => void, onError?: (e: unknown) => void): Unsubscribe;
  /** Avisa agora e a cada mudança nas listas ou itens de compras. */
  watchShopping(onChange: () => void, onError?: (e: unknown) => void): Unsubscribe;
  /** Avisa agora e a cada mudança nos ativos ou movimentos de investimento. */
  watchInvestments(onChange: () => void, onError?: (e: unknown) => void): Unsubscribe;
}

// ---------- Implementação comum ----------

const invalid = (cause?: unknown) => new RepositoryError('validation', { cause });
const ALL_DATES = { from: '0001-01-01', to: '9999-12-31' } as const;
const notFound = () => new RepositoryError('not_found');
const refuse = (reason: string) => new RepositoryError('conflict', { cause: new RangeError(reason) });

/** Erros de regra do domain (RangeError) viram `validation`; o resto passa como está. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (isRepositoryError(e)) throw e;
    if (e instanceof RangeError) throw invalid(e);
    throw new RepositoryError('unavailable', { cause: e });
  }
}

const byName = <T extends { name: string; id: string; sort_order: number }>(a: T, b: T) =>
  a.sort_order - b.sort_order ||
  a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }) || (a.id < b.id ? -1 : 1);

export function createFinanceRepositories(store: FinanceStore, userId: string, clock?: () => Date): FinanceRepositories {
  async function alive<K extends FinanceTable>(db: FinanceStoreReads, table: K, id: string): Promise<FinanceRows[K]> {
    const row = await db.get(table, id);
    if (!row || row.deleted_at !== null) throw notFound();
    return row;
  }
  async function aliveOrInvalid<K extends FinanceTable>(db: FinanceStoreReads, table: K, id: string) {
    const row = await db.get(table, id);
    if (!row || row.deleted_at !== null) throw invalid();
    return row;
  }

  async function checkAccount(db: FinanceStoreReads, a: Account) {
    if (a.kind !== 'credit_card') return;
    const payer = await aliveOrInvalid(db, 'accounts', a.payment_account_id!);
    if (payer.kind === 'credit_card' || payer.is_reserve || payer.id === a.id) throw invalid();
  }

  function checkEmptyReserve(account: Account, transactions: readonly Transaction[], flows: ReturnType<typeof accountFlows>) {
    if (accountBalance(account, transactions, flows) !== 0) {
      throw refuse('Zere o saldo da caixinha por transferência antes de arquivar ou excluir.');
    }
  }

  async function investmentFlows(db: FinanceStoreReads) {
    return accountFlows(await db.listAlive('investment_assets'), await db.listAlive('investment_movements'));
  }

  /** Confere referências e completa o mês da fatura. Devolve a linha pronta para gravar. */
  async function checkMovement<T extends Transaction | Recurrence>(db: FinanceStoreReads, row: T): Promise<T> {
    const account = await aliveOrInvalid(db, 'accounts', row.account_id);
    const target = row.to_account_id ? await aliveOrInvalid(db, 'accounts', row.to_account_id) : null;
    const category = row.category_id ? await aliveOrInvalid(db, 'categories', row.category_id) : null;
    if (!checkCategoryFits(row.type, account.kind, category)) throw invalid();
    if (row.type === 'transfer' &&
      ((account.is_reserve && target?.kind === 'credit_card') || (account.kind === 'credit_card' && target?.is_reserve))) throw invalid();
    // Pagamento de fatura é avulso e ligado a uma fatura; não existe como regra recorrente.
    if (!('invoice_month' in row)) {
      if (target?.kind === 'credit_card') throw invalid();
      return row;
    }
    const tx = row as Transaction;
    if (account.kind === 'credit_card' && tx.type !== 'transfer' && tx.invoice_month === null) {
      return { ...row, invoice_month: invoiceMonthFor(tx.date, { closing_day: account.closing_day!, due_day: account.due_day! }) };
    }
    if (target?.kind === 'credit_card' && tx.invoice_month === null) throw invalid();
    return row;
  }

  /** Campos de ocorrência (`recurrence_id`, `occurrence_date`) só entram por `upsertOccurrence`. */
  async function buildTransaction(db: FinanceStoreReads, input: TransactionInput, occurrence = false): Promise<Transaction> {
    const { id, ...draft } = input;
    if (!occurrence && (draft.recurrence_id != null || draft.occurrence_date != null)) throw invalid();
    const base = newTransaction(draft, userId, clock);
    return checkMovement(db, id ? { ...base, id } : base);
  }

  async function changeTransaction(id: string, patch: TransactionPatch) {
    return guard(() =>
      store.transaction(async (db) => {
        if (patch.recurrence_id !== undefined || patch.occurrence_date !== undefined) throw invalid();
        const current = await alive(db, 'transactions', id);
        // Trocou a conta: o mês da fatura é recalculado (cartão) ou some (outra conta).
        const accountChanged = patch.account_id !== undefined && patch.account_id !== current.account_id;
        const changes = accountChanged && patch.invoice_month === undefined && current.type !== 'transfer' ? { ...patch, invoice_month: null } : patch;
        const next = await checkMovement(db, applyTransactionPatch(current, changes, clock));
        await db.put('transactions', next);
        return next;
      }),
    );
  }

  /** Grava `sort_order` = índice em `ids` numa só transação (tudo ou nada). */
  function reorder(table: 'accounts' | 'categories', ids: readonly string[]): Promise<void> {
    return guard(() =>
      store.transaction(async (db) => {
        if (new Set(ids).size !== ids.length) throw invalid();
        const rows = [];
        for (const id of ids) rows.push(await alive(db, table, id));
        for (const [index, row] of rows.entries()) {
          if (row.sort_order === index) continue;
          await db.put(table, { ...row, sort_order: index, updated_at: nowIso(clock) } as never);
        }
      }),
    );
  }

  const accounts: AccountsRepository = {
    list: (query = {}) =>
      guard(async () =>
        (await store.listAlive('accounts')).filter((a) => query.includeArchived || !a.archived).sort(byName),
      ),
    get: (id) => guard(async () => ((r) => (r && r.deleted_at === null ? r : null))(await store.get('accounts', id))),
    create: (draft) =>
      guard(() =>
        store.transaction(async (db) => {
          const a = newAccount(draft, userId, clock);
          await checkAccount(db, a);
          await db.put('accounts', a);
          return a;
        }),
      ),
    update: (id, patch) =>
      guard(() =>
        store.transaction(async (db) => {
          const current = await alive(db, 'accounts', id);
          const a = applyAccountPatch(current, patch, clock);
          if (current.is_reserve !== a.is_reserve) throw invalid();
          if (a.is_reserve && a.archived && (!current.archived || a.initial_balance_cents !== current.initial_balance_cents)) {
            const history = await db.transactionsInRange({ ...ALL_DATES, accountId: id });
            const flows = await investmentFlows(db);
            checkEmptyReserve(current, history, flows);
            checkEmptyReserve(a, history, flows);
          }
          await checkAccount(db, a);
          await db.put('accounts', a);
          return a;
        }),
      ),
    archive: (id) => accounts.update(id, { archived: true }),
    unarchive: (id) => accounts.update(id, { archived: false }),
    reorder: (ids) => reorder('accounts', ids),
    removalImpact: (id) =>
      guard(async () => {
        await alive(store, 'accounts', id);
        const [txs, rules, all] = await Promise.all([
          store.transactionsInRange({ ...ALL_DATES, accountId: id }),
          store.listAlive('recurrences'),
          store.listAlive('accounts'),
        ]);
        return {
          transactions: txs.length,
          recurrences: rules.filter((r) => r.account_id === id || r.to_account_id === id).length,
          paysCards: all.filter((a) => a.kind === 'credit_card' && a.payment_account_id === id),
        };
      }),
    remove: (id) =>
      guard(() =>
        store.transaction(async (db) => {
          const account = await alive(db, 'accounts', id);
          const payer = (await db.listAlive('accounts')).some((a) => a.kind === 'credit_card' && a.payment_account_id === id);
          if (payer) throw new RepositoryError('conflict');
          const history = await db.transactionsInRange({ ...ALL_DATES, accountId: id });
          const rules = (await db.listAlive('recurrences')).filter((r) => r.account_id === id || r.to_account_id === id);
          if (account.is_reserve) {
            const flows = await investmentFlows(db);
            checkEmptyReserve(account, history, flows);
            if (history.length > 0 || rules.length > 0 || flows.some((flow) => flow.account_id === id)) {
              throw refuse('Arquive a caixinha para preservar seu histórico.');
            }
          }
          for (const t of history) {
            await db.put('transactions', softDelete(t, clock));
          }
          for (const r of rules) await db.put('recurrences', softDelete(r, clock));
          await db.put('accounts', softDelete(account, clock));
        }),
      ),
  };

  const categories: CategoriesRepository = {
    list: (query = {}) =>
      guard(async () =>
        (await store.listAlive('categories'))
          .filter((c) => (query.includeArchived || !c.archived) && (!query.kind || c.kind === query.kind))
          .sort(byName),
      ),
    get: (id) => guard(async () => ((r) => (r && r.deleted_at === null ? r : null))(await store.get('categories', id))),
    create: (draft) =>
      guard(async () => {
        const c = newCategory(draft, userId, clock);
        await store.put('categories', c);
        return c;
      }),
    createWithBudget: (draft, budget) =>
      guard(() =>
        store.transaction(async (db) => {
          const c = newCategory(draft, userId, clock);
          await db.put('categories', c);
          if (budget && budget.amount_cents !== 0) await putBudget(db, c.id, budget.month, budget.amount_cents);
          return c;
        }),
      ),
    update: (id, patch) =>
      guard(() =>
        store.transaction(async (db) => {
          const c = applyCategoryPatch(await alive(db, 'categories', id), patch, clock);
          await db.put('categories', c);
          return c;
        }),
      ),
    archive: (id) => categories.update(id, { archived: true }),
    unarchive: (id) => categories.update(id, { archived: false }),
    reorder: (ids) => reorder('categories', ids),
    ensureDefaults: (defaults) =>
      guard(() =>
        store.transaction(async (db) => {
          const created: Category[] = [];
          for (const { key, ...draft } of defaults) {
            const id = defaultCategoryId(userId, key);
            if (await db.get('categories', id)) continue;
            const c = { ...newCategory(draft, userId, clock), id };
            await db.put('categories', c);
            created.push(c);
          }
          return created;
        }),
      ),
  };

  /**
   * Restaurar um só lançamento não pode trazer de volta uma linha órfã: a conta (ou a de destino) excluída apagou os
   * lançamentos dela, e uma parcela não volta sozinha se outras da mesma compra seguem excluídas (o desfazer da compra
   * inteira usa `restoreMany`).
   */
  async function checkRestorable(db: FinanceStoreReads, t: Transaction) {
    for (const accountId of [t.account_id, t.to_account_id]) {
      if (!accountId) continue;
      const account = await db.get('accounts', accountId);
      if (!account || account.deleted_at !== null) throw refuse('A conta deste lançamento foi excluída.');
    }
    if (!t.installment_of || t.installment_index === null || t.installment_count === null) return;
    // A série vai da parcela da primeira linha (a que dá o id do grupo) até a última.
    const head = t.installment_of === t.id ? t : await db.get('transactions', t.installment_of);
    const first = head?.installment_index ?? t.installment_index;
    const alive = (await db.transactionsInRange({ ...ALL_DATES, accountId: t.account_id })).filter(
      (x) => x.installment_of === t.installment_of && x.id !== t.id,
    );
    if (alive.length < t.installment_count - first) throw refuse('As outras parcelas desta compra também foram excluídas.');
  }

  const transactions: TransactionsRepository = {
    get: (id) => guard(async () => ((r) => (r && r.deleted_at === null ? r : null))(await store.get('transactions', id))),
    listRange: (query) => guard(() => store.transactionsInRange(query)),
    listByInvoice: (cardId, month) => guard(() => store.transactionsByInvoice(cardId, month)),
    listForRecurrences: (ids) => guard(async () => (ids.length === 0 ? [] : store.transactionsForRecurrences(ids))),
    watchRange: (query, listener, onError) =>
      store.watchTransactions(query, listener, (e) => onError?.(isRepositoryError(e) ? e : new RepositoryError('unavailable', { cause: e }))),
    create: (input) =>
      guard(() =>
        store.transaction(async (db) => {
          const t = await buildTransaction(db, input);
          if (input.id && (await db.get('transactions', input.id))) throw new RepositoryError('conflict');
          await db.put('transactions', t);
          return t;
        }),
      ),
    createMany: (inputs) =>
      guard(() =>
        store.transaction(async (db) => {
          const rows: Transaction[] = [];
          for (const input of inputs) rows.push(await buildTransaction(db, input));
          for (const t of rows) await db.put('transactions', t);
          return rows;
        }),
      ),
    recordReserveMovement: (input) =>
      guard(() =>
        store.transaction(async (db) => {
          const { id, kind, reserveId, accountId, cents, date } = parseOrThrow(reserveMovementSchema, input);
          if (date > localDateOf(nowIso(clock))!) throw invalid();
          const deposit = kind === 'deposit';
          const income = kind === 'income';
          const movement = {
            type: income ? 'income' as const : 'transfer' as const,
            status: 'confirmed' as const,
            account_id: deposit ? accountId! : reserveId,
            to_account_id: income ? null : deposit ? reserveId : accountId!,
            amount_cents: cents,
            date,
            description: income ? 'Rendimento da caixinha' : deposit ? 'Guardar na caixinha' : 'Resgate da caixinha',
          };
          const existing = await db.get('transactions', id);
          if (existing) {
            const same = Object.entries(movement).every(([key, value]) => existing[key as keyof Transaction] === value);
            if (existing.deleted_at === null && same) return existing;
            throw refuse('Já existe um lançamento com este identificador.');
          }
          const reserve = await aliveOrInvalid(db, 'accounts', reserveId);
          if (!reserve.is_reserve || reserve.archived) throw invalid();
          if (accountId) {
            const counterpart = await aliveOrInvalid(db, 'accounts', accountId);
            if (counterpart.archived || counterpart.kind === 'credit_card') throw invalid();
          }
          const row = await buildTransaction(db, { ...movement, id });
          await db.put('transactions', row);
          return row;
        }),
      ),
    update: changeTransaction,
    adjustBalance: (accountId, bankCents, date) =>
      guard(() =>
        store.transaction(async (db) => {
          const account = await alive(db, 'accounts', accountId);
          if (account.kind === 'credit_card') throw invalid();
          // O saldo mostrado inclui aportes e resgates de investimento ligados à conta.
          const flows = await investmentFlows(db);
          const current = accountBalance(account, await db.transactionsInRange({ ...ALL_DATES, accountId }), flows);
          const adjustment = balanceAdjustment(current, bankCents);
          if (!adjustment) return null;
          const t = await buildTransaction(db, { ...adjustment, date, account_id: accountId, is_adjustment: true, description: ADJUSTMENT_DESCRIPTION });
          await db.put('transactions', t);
          return t;
        }),
      ),
    confirm: (id, changes = {}) => changeTransaction(id, { ...changes, status: 'confirmed' }),
    skip: (id) => changeTransaction(id, { status: 'skipped' }),
    upsertOccurrence: (input) =>
      guard(() =>
        store.transaction(async (db) => {
          if (!input.recurrence_id || !input.occurrence_date) throw invalid();
          if (input.id !== occurrenceId(input.recurrence_id, input.occurrence_date)) throw invalid();
          await aliveOrInvalid(db, 'recurrences', input.recurrence_id);
          const built = await buildTransaction(db, input, true);
          const existing = await db.get('transactions', input.id);
          const row = existing ? { ...built, created_at: existing.created_at, updated_at: nowIso(clock) } : built;
          await db.put('transactions', row);
          return row;
        }),
      ),
    remove: (id) =>
      guard(() =>
        store.transaction(async (db) => {
          await db.put('transactions', softDelete(await alive(db, 'transactions', id), clock));
        }),
      ),
    removeMany: (ids) =>
      guard(() =>
        store.transaction(async (db) => {
          const rows = [];
          for (const id of ids) rows.push(await alive(db, 'transactions', id));
          for (const row of rows) await db.put('transactions', softDelete(row, clock));
        }),
      ),
    restoreMany: (ids) =>
      guard(() =>
        store.transaction(async (db) => {
          for (const id of ids) {
            const row = await db.get('transactions', id);
            if (!row) throw notFound();
            await db.put('transactions', restoreEntity(row, clock));
          }
        }),
      ),
    restore: (id) =>
      guard(() =>
        store.transaction(async (db) => {
          const current = await db.get('transactions', id);
          if (!current) throw notFound();
          if (current.deleted_at !== null) await checkRestorable(db, current);
          const t = restoreEntity(current, clock);
          await db.put('transactions', t);
          return t;
        }),
      ),
  };

  const recurrences: RecurrencesRepository = {
    listActive: (on) =>
      guard(async () =>
        (await store.listAlive('recurrences'))
          .filter((r) => r.end_date === null || r.end_date >= on)
          .sort((a, b) => (a.start_date < b.start_date ? -1 : a.start_date > b.start_date ? 1 : a.id < b.id ? -1 : 1)),
      ),
    get: (id) => guard(async () => ((r) => (r && r.deleted_at === null ? r : null))(await store.get('recurrences', id))),
    create: (draft) =>
      guard(() =>
        store.transaction(async (db) => {
          const r = await checkMovement(db, newRecurrence(draft, userId, clock));
          await db.put('recurrences', r);
          return r;
        }),
      ),
    update: (id, patch) =>
      guard(() =>
        store.transaction(async (db) => {
          const r = await checkMovement(db, applyRecurrencePatch(await alive(db, 'recurrences', id), patch, clock));
          await db.put('recurrences', r);
          return r;
        }),
      ),
    end: (id, endDate) => recurrences.update(id, { end_date: endDate }),
    remove: (id) =>
      guard(() =>
        store.transaction(async (db) => {
          const rule = await alive(db, 'recurrences', id);
          for (const row of await db.transactionsForRecurrences([rule.id])) {
            if (row.deleted_at === null && row.status === 'planned') await db.put('transactions', softDelete(row, clock));
          }
          await db.put('recurrences', softDelete(rule, clock));
        }),
      ),
    split: (id, from, changes) =>
      guard(() =>
        store.transaction(async (db) => {
          const current = await alive(db, 'recurrences', id);
          const { endedPatch, next } = splitRecurrence(current, from, changes);
          const ended = applyRecurrencePatch(current, endedPatch, clock);
          // A regra nova herda a data de cadastro: um atrasado a partir de `from` continua aparecendo.
          const created = { ...(await checkMovement(db, newRecurrence(next, userId, clock))), created_at: current.created_at };
          await db.put('recurrences', ended);
          await db.put('recurrences', created);
          // Linhas já gravadas dali em diante passam para a regra nova (sem órfãs e sem contar duas vezes).
          for (const row of await db.transactionsForRecurrences([current.id])) {
            if (row.occurrence_date === null || row.occurrence_date < from) continue;
            const movedId = occurrenceId(created.id, row.occurrence_date);
            await db.put('transactions', { ...row, id: movedId, recurrence_id: created.id, updated_at: nowIso(clock) });
            await db.put('transactions', softDelete(row, clock));
          }
          return { ended, next: created };
        }),
      ),
  };

  /** Grava o orçamento (só categoria de despesa), com id fixo por categoria e mês. */
  async function putBudget(db: FinanceStoreTx, categoryId: string, startsMonth: Month, amountCents: number): Promise<Budget> {
    const category = await aliveOrInvalid(db, 'categories', categoryId);
    if (category.kind !== 'expense') throw invalid();
    // Id fixo por categoria e mês: dois aparelhos offline gravam a mesma linha (sem esbarrar no índice único).
    const id = budgetId(categoryId, startsMonth);
    const candidate = { ...newBudget({ category_id: categoryId, starts_month: startsMonth, amount_cents: amountCents }, userId, clock), id };
    const existing = await db.get('budgets', id);
    const row = existing ? { ...existing, amount_cents: candidate.amount_cents, deleted_at: null, updated_at: nowIso(clock) } : candidate;
    await db.put('budgets', row);
    return row;
  }

  const budgets: BudgetsRepository = {
    list: () =>
      guard(async () =>
        (await store.listAlive('budgets')).sort((a, b) =>
          a.category_id === b.category_id ? (a.starts_month < b.starts_month ? -1 : 1) : a.category_id < b.category_id ? -1 : 1,
        ),
      ),
    set: (categoryId, startsMonth, amountCents) =>
      guard(() => store.transaction((db) => putBudget(db, categoryId, startsMonth, amountCents))),
    remove: (id) =>
      guard(() =>
        store.transaction(async (db) => {
          await db.put('budgets', softDelete(await alive(db, 'budgets', id), clock));
        }),
      ),
  };

  const shopping = createShoppingRepository({ store, userId, clock, buildTransaction: (db, input) => buildTransaction(db, input), guard });

  const investments = createInvestmentsRepository({ store, userId, clock, guard });

  return { accounts, categories, transactions, recurrences, budgets, shopping, investments };
}
