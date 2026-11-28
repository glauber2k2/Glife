// Pago automaticamente: movimentação do banco que bate exatamente com um único previsto (ou com o restante de uma
// fatura fechada) vira pagamento sem perguntar. Puro o bastante para testar: as gravações chegam por `deps`.
import { autoInvoicePaymentId, type IsoDate, type Month, type PlannedItem, type Transaction } from '@glife/domain/finance';
import { friendlyName, matchPlanned, type BankAccountLink, type BankImport, type OpenInvoice, type ResolvedStatus } from '@glife/domain/openfinance';

import type { ImmediateNotice } from '@/shared/lib/notices/types';

import { MONTH_NAMES } from '../components/format';

export interface AutoSettleDeps {
  pending: readonly BankImport[];
  links: readonly BankAccountLink[];
  planned: readonly PlannedItem[];
  invoices: readonly OpenInvoice[];
  /** confirma o previsto e devolve o id da linha confirmada */
  settle: (item: PlannedItem, changes: { amount_cents: number; date: IsoDate }) => Promise<string | null>;
  /** `id` fixo por movimentação: dois aparelhos que pagam ao mesmo tempo gravam a mesma linha */
  payInvoice: (p: { cardId: string; month: Month; cents: number; fromId: string; date: IsoDate; id: string }) => Promise<string | null>;
  resolve: (id: string, status: ResolvedStatus, transactionId: string | null) => Promise<void>;
}

export interface AutoPaid {
  imp: BankImport;
  title: string;
}

const invoiceTitle = (m: Month) => `Fatura de ${MONTH_NAMES[Number(m.slice(5, 7)) - 1]}`;

export async function runAutoSettle(deps: AutoSettleDeps): Promise<{ paid: AutoPaid[] }> {
  const paid: AutoPaid[] = [];
  const used = new Set<string>();
  const usedInvoices = new Set<string>();
  for (const imp of deps.pending) {
    // O usuário desfez um pago automaticamente desta (em qualquer aparelho): nunca de novo.
    if (imp.auto_skip) continue;
    const accountId = deps.links.find((l) => l.id === imp.link_id)?.account_id;
    if (!accountId) continue;
    const match = matchPlanned(
      imp,
      accountId,
      deps.planned.filter((p) => !used.has(p.key)),
      deps.invoices.filter((i) => !usedInvoices.has(`${i.cardId}:${i.month}`)),
    );
    try {
      if (match.kind === 'auto') {
        used.add(match.item.key);
        const txId = await deps.settle(match.item, { amount_cents: imp.amount_cents, date: imp.date });
        await deps.resolve(imp.id, 'auto_paid', txId);
        paid.push({ imp, title: match.item.description || 'Previsto' });
      } else if (match.kind === 'invoice') {
        usedInvoices.add(`${match.cardId}:${match.month}`);
        const txId = await deps.payInvoice({ cardId: match.cardId, month: match.month, cents: imp.amount_cents, fromId: accountId, date: imp.date, id: autoInvoicePaymentId(imp.id) });
        await deps.resolve(imp.id, 'auto_paid', txId);
        paid.push({ imp, title: invoiceTitle(match.month) });
      }
    } catch (e) {
      // Fica na fila para o usuário decidir; as outras seguem.
      console.warn('Falha ao pagar sozinho uma movimentação do banco', e);
    }
  }
  return { paid };
}

export interface UndoAutoDeps {
  remove: (txId: string) => Promise<void>;
  toPlanned: (txId: string) => Promise<void>;
  reopen: (importId: string, opts: { blockAuto: boolean }) => Promise<void>;
}

/**
 * Desfaz um pago automaticamente: ocorrência de recorrência e pagamento de fatura (linhas que o Glife criou) saem;
 * previsto avulso volta a previsto. A movimentação volta para a fila e não é paga sozinha de novo.
 */
export async function undoAutoPaid(
  deps: UndoAutoDeps,
  imp: BankImport,
  tx: Pick<Transaction, 'id' | 'recurrence_id' | 'type' | 'invoice_month'> | null,
): Promise<void> {
  if (tx) {
    if (tx.recurrence_id || (tx.type === 'transfer' && tx.invoice_month)) await deps.remove(tx.id);
    else await deps.toPlanned(tx.id);
  }
  await deps.reopen(imp.id, { blockAuto: true });
}

/** Um aviso por lote: pagos sozinhos têm prioridade; senão, as movimentações novas na fila. */
export function bankNoticeFor(input: {
  paid: readonly AutoPaid[];
  fresh: readonly Pick<BankImport, 'amount_cents' | 'direction' | 'description_raw'>[];
  bankName: string;
  money: (cents: number) => string;
}): ImmediateNotice | null {
  const { paid, fresh, bankName, money } = input;
  if (paid.length === 1) {
    return { key: 'bank-paid', title: `Marcado como pago: ${paid[0]!.title}`, body: 'Igual ao previsto. Dá para desfazer em Para revisar.', url: '/financas/revisar' };
  }
  if (paid.length > 1) {
    return { key: 'bank-paid', title: `${paid.length} previstos marcados como pagos`, body: paid.map((p) => p.title).join(', ').slice(0, 180), url: '/financas/revisar' };
  }
  if (fresh.length === 1) {
    const f = fresh[0]!;
    const what = f.direction === 'debit' ? 'Compra' : 'Entrada';
    return { key: 'bank-review', title: `${what} de ${money(f.amount_cents)} no ${bankName}`, body: `Parece ${friendlyName(f.description_raw)}. Toque para lançar.`, url: '/financas/revisar' };
  }
  if (fresh.length > 1) {
    return { key: 'bank-review', title: `${fresh.length} movimentações do ${bankName} para revisar`, body: 'Toque para lançar ou descartar.', url: '/financas/revisar' };
  }
  return null;
}
