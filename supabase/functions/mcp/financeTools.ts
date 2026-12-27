// Executores de finanças no MCP: lançamentos (com aviso de prováveis repetidos), contas e categorias (só leitura).
// Regras e gravação em lote são dos repositórios do domínio; aqui só a conversa com o modelo e motivos claros de recusa.
import {
  accountBalance,
  accountFlows,
  checkCategoryFits,
  splitDuplicateTransactions,
  type Account,
  type Category,
  type FinanceRepositories,
  type Transaction,
  type TransactionInput,
  type TransactionPatch,
} from '@glife/domain/finance';

import { latest, publicRow, refuse, renamed, spanOf, type McpExecutor } from './toolKit.ts';

const COLUMNS = { account: 'account_id', to_account: 'to_account_id', category: 'category_id' };
const ALL = { from: '0001-01-01', to: '9999-12-31' };
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

type Refs = { accounts: Map<string, Account>; categories: Map<string, Category> };

/** Motivo da recusa de um lançamento, ou null. O repositório confere de novo; aqui é para o erro dizer o que houve. */
function problemOf(t: Pick<Transaction, 'type' | 'account_id'> & Partial<Transaction>, { accounts, categories }: Refs): string | null {
  const account = accounts.get(t.account_id);
  if (!account) return 'conta não encontrada (veja finance_accounts_list)';
  if (t.type === 'transfer') {
    if (!t.to_account_id) return 'transferência precisa de to_account';
    if (t.to_account_id === t.account_id) return 'origem e destino devem ser diferentes';
    const target = accounts.get(t.to_account_id);
    if (!target) return 'conta de destino não encontrada (veja finance_accounts_list)';
    if (target.kind === 'credit_card' && !t.invoice_month) return 'pagamento de fatura precisa de invoice_month (AAAA-MM)';
    if (t.category_id) return 'transferência não tem categoria';
  } else if (t.to_account_id) return 'só transferência tem to_account';
  if (t.category_id) {
    const category = categories.get(t.category_id);
    if (!category) return 'categoria não encontrada (veja finance_categories_list)';
    if (!checkCategoryFits(t.type, account.kind, category)) return 'a categoria não combina com o tipo do lançamento';
  }
  return null;
}

export function createFinanceMcpTools(repos: FinanceRepositories): Record<string, McpExecutor> {
  const refs = async (): Promise<Refs> => {
    const [accounts, categories] = await Promise.all([repos.accounts.list({ includeArchived: true }), repos.categories.list({ includeArchived: true })]);
    return { accounts: new Map(accounts.map((a) => [a.id, a])), categories: new Map(categories.map((c) => [c.id, c])) };
  };

  return {
    async finance_accounts_list(input) {
      const { include_archived } = input as { include_archived: boolean };
      const [accounts, txs, inv] = await Promise.all([repos.accounts.list({ includeArchived: include_archived }), repos.transactions.listRange(ALL), repos.investments.snapshot()]);
      const flows = accountFlows(inv.assets, inv.movements);
      return {
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.name,
          kind: a.kind,
          is_reserve: a.is_reserve,
          archived: a.archived,
          balance_cents: accountBalance(a, txs, flows),
          ...(a.kind === 'credit_card' ? { closing_day: a.closing_day, due_day: a.due_day, credit_limit_cents: a.credit_limit_cents, payment_account_id: a.payment_account_id } : {}),
        })),
      };
    },
    async finance_categories_list(input) {
      const { include_archived } = input as { include_archived: boolean };
      const rows = await repos.categories.list({ includeArchived: include_archived });
      return { categories: rows.map((c) => ({ id: c.id, name: c.name, kind: c.kind, archived: c.archived })) };
    },
    async transactions_list(input) {
      const { from, to, account, category, type, query, limit } = input as { from: string; to: string; account?: string; category?: string; type?: string; query?: string; limit: number };
      const q = query ? fold(query) : '';
      const found = (await repos.transactions.listRange({ from, to, accountId: account })).filter(
        (t) => (!category || t.category_id === category) && (!type || t.type === type) && (!q || fold(t.description).includes(q)),
      );
      const { total, rows } = latest(found, limit);
      return { total, transactions: rows.map(publicRow) };
    },
    async transactions_create(input) {
      const { transactions, allow_duplicates } = input as { transactions: object[]; allow_duplicates: boolean };
      const drafts = transactions.map((t) => renamed(t, COLUMNS) as unknown as TransactionInput);
      const known = await refs();
      drafts.forEach((d, i) => {
        const problem = problemOf(d as Transaction, known);
        if (problem) throw refuse(`Item ${i + 1}: ${problem}. Nada foi gravado.`);
      });
      const split = allow_duplicates
        ? { fresh: drafts.map((_, i) => i), duplicates: [] }
        : splitDuplicateTransactions(
            drafts.map((d) => ({ type: d.type, amount_cents: d.amount_cents, date: d.date, account_id: d.account_id, to_account_id: d.to_account_id ?? null })),
            await repos.transactions.listRange(spanOf(drafts.map((d) => d.date))),
            (await repos.investments.snapshot()).movements,
          );
      const created = split.fresh.length ? await repos.transactions.createMany(split.fresh.map((i) => drafts[i]!)) : [];
      return { created: created.map(publicRow), duplicates: split.duplicates.map((d) => ({ item: transactions[d.index], existing: d.existing })) };
    },
    async transaction_update(input) {
      const { transaction, ...rest } = input as { transaction: string } & Record<string, unknown>;
      const patch = renamed(rest, COLUMNS) as TransactionPatch;
      const current = await repos.transactions.get(transaction);
      if (current) {
        const problem = problemOf({ ...current, ...patch }, await refs());
        if (problem) throw refuse(`Não alterado: ${problem}.`);
      }
      return publicRow(await repos.transactions.update(transaction, patch));
    },
    async transactions_trash(input) {
      await repos.transactions.removeMany([...new Set((input as { transactions: string[] }).transactions)]);
      return { ok: true };
    },
    async transactions_restore(input) {
      const ids = [...new Set((input as { transactions: string[] }).transactions)];
      // Um só: o repositório recusa se a conta ou as outras parcelas foram excluídas. Vários: voltam juntos.
      if (ids.length === 1) await repos.transactions.restore(ids[0]!);
      else await repos.transactions.restoreMany(ids);
      return { ok: true };
    },
  };
}
