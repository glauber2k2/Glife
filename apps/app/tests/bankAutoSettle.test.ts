import type { PlannedItem } from '@glife/domain/finance';
import { newBankAccountLink, newBankImport, type BankImport } from '@glife/domain/openfinance';
import { describe, expect, it, vi } from 'vitest';

import { autoInvoicePaymentId } from '@glife/domain/finance';

import { bankNoticeFor, runAutoSettle, undoAutoPaid } from '../src/features/finance/hooks/bankAutoSettle';

const U = '00000000-0000-4000-8000-000000000001';
const CONN = '00000000-0000-4000-8000-0000000000c1';
const NU = '00000000-0000-4000-8000-00000000a001';
const CARD = '00000000-0000-4000-8000-00000000a003';
const link = { ...newBankAccountLink({ connection_id: CONN, provider_account_id: 'bank-1', kind: 'checking', name: 'Conta', account_id: NU }, U) };

let n = 0;
function imp(over: Partial<BankImport> = {}): BankImport {
  n += 1;
  return {
    ...newBankImport({
      connection_id: CONN, link_id: link.id, provider_tx_id: `p${n}`, date: '2026-11-28', amount_cents: 2190, direction: 'debit',
      description_raw: 'SPOTIFY', merchant_key: 'SPOTIFY', provider_category: null, installment_index: null, installment_count: null,
    }, U),
    ...over,
  };
}
function planned(over: Partial<PlannedItem> = {}): PlannedItem {
  n += 1;
  return {
    key: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, transactionId: null, recurrenceId: 'r', occurrenceDate: '2026-11-27', type: 'expense',
    account_id: NU, to_account_id: null, category_id: null, description: 'Spotify Família', amount_cents: 2190, date: '2026-11-27',
    installment_index: null, installment_count: null, ...over,
  };
}
function deps(over: Partial<Parameters<typeof runAutoSettle>[0]> = {}) {
  return {
    pending: [] as BankImport[],
    links: [link],
    planned: [] as PlannedItem[],
    invoices: [],
    settle: vi.fn(async (item: PlannedItem) => item.transactionId ?? item.key),
    payInvoice: vi.fn(async () => 'tx-invoice'),
    resolve: vi.fn(async () => undefined),
    ...over,
  };
}

describe('pago automaticamente', () => {
  it('confirma o previsto exato com valor e data do banco e marca a importação', async () => {
    const p = planned();
    const i = imp();
    const d = deps({ pending: [i], planned: [p] });
    const out = await runAutoSettle(d);
    expect(d.settle).toHaveBeenCalledWith(p, { amount_cents: 2190, date: '2026-11-28' });
    expect(d.resolve).toHaveBeenCalledWith(i.id, 'auto_paid', p.key);
    expect(out.paid).toEqual([{ imp: i, title: 'Spotify Família' }]);
  });

  it('dois candidatos → não paga', async () => {
    const d = deps({ pending: [imp()], planned: [planned(), planned()] });
    expect((await runAutoSettle(d)).paid).toEqual([]);
    expect(d.settle).not.toHaveBeenCalled();
  });

  it('o mesmo previsto não paga duas movimentações iguais', async () => {
    const d = deps({ pending: [imp(), imp()], planned: [planned()] });
    expect((await runAutoSettle(d)).paid).toHaveLength(1);
  });

  it('fatura: registra o pagamento no mês certo', async () => {
    const i = imp({ amount_cents: 178110 });
    const d = deps({ pending: [i], invoices: [{ cardId: CARD, month: '2026-12', remaining: 178110, paymentAccountId: NU }] });
    const out = await runAutoSettle(d);
    expect(d.payInvoice).toHaveBeenCalledWith({ cardId: CARD, month: '2026-12', cents: 178110, fromId: NU, date: '2026-11-28', id: autoInvoicePaymentId(i.id) });
    expect(d.resolve).toHaveBeenCalledWith(i.id, 'auto_paid', 'tx-invoice');
    expect(out.paid[0]?.title).toBe('Fatura de dezembro');
  });

  it('pula o que o usuário já desfez (em qualquer aparelho) e conta não ligada', async () => {
    const skipped = imp({ auto_skip: true });
    const orphan = imp({ link_id: null });
    const d = deps({ pending: [skipped, orphan], planned: [planned()] });
    expect((await runAutoSettle(d)).paid).toEqual([]);
  });

  it('falha numa não impede as outras e não marca a que falhou', async () => {
    const a = imp();
    const b = imp({ amount_cents: 5000 });
    const settle = vi.fn(async (item: PlannedItem) => { if (item.amount_cents === 2190) throw new Error('x'); return item.key; });
    const d = deps({ pending: [a, b], planned: [planned(), planned({ amount_cents: 5000, description: 'Academia' })], settle });
    const out = await runAutoSettle(d);
    expect(out.paid.map((p) => p.title)).toEqual(['Academia']);
    expect(d.resolve).not.toHaveBeenCalledWith(a.id, 'auto_paid', expect.anything());
  });
});

describe('desfazer o pago automaticamente', () => {
  const mk = () => ({ remove: vi.fn(async () => undefined), toPlanned: vi.fn(async () => undefined), reopen: vi.fn(async () => undefined) });
  it('ocorrência de recorrência: apaga a linha e volta a calculada', async () => {
    const d = mk();
    const i = imp({ status: 'auto_paid', transaction_id: 'tx' });
    await undoAutoPaid(d, i, { id: 'tx', recurrence_id: 'r', type: 'expense', invoice_month: null });
    expect(d.remove).toHaveBeenCalledWith('tx');
    expect(d.reopen).toHaveBeenCalledWith(i.id, { blockAuto: true });
  });
  it('pagamento de fatura criado pelo Glife: apaga', async () => {
    const d = mk();
    await undoAutoPaid(d, imp(), { id: 'tx', recurrence_id: null, type: 'transfer', invoice_month: '2026-12' });
    expect(d.remove).toHaveBeenCalledWith('tx');
  });
  it('previsto avulso: volta a previsto', async () => {
    const d = mk();
    await undoAutoPaid(d, imp(), { id: 'tx', recurrence_id: null, type: 'expense', invoice_month: null });
    expect(d.toPlanned).toHaveBeenCalledWith('tx');
    expect(d.remove).not.toHaveBeenCalled();
  });
});

describe('texto do aviso', () => {
  it('pagos e fila nova', () => {
    expect(bankNoticeFor({ paid: [{ imp: imp(), title: 'Spotify Família' }], fresh: [], bankName: 'Nubank', money: (c) => `R$ ${c / 100}` }))
      .toEqual({ key: 'bank-paid', title: 'Marcado como pago: Spotify Família', body: 'Igual ao previsto. Dá para desfazer em Para revisar.', url: '/financas/revisar' });
    expect(bankNoticeFor({ paid: [], fresh: [imp({ amount_cents: 4390, description_raw: 'PAG*JOSE' })], bankName: 'Nubank', money: (c) => `R$ ${c / 100}` })?.title)
      .toBe('Compra de R$ 43.9 no Nubank');
    expect(bankNoticeFor({ paid: [], fresh: [imp(), imp(), imp()], bankName: 'Nubank', money: String })?.title).toBe('3 movimentações do Nubank para revisar');
    expect(bankNoticeFor({ paid: [], fresh: [], bankName: 'Nubank', money: String })).toBeNull();
  });
});
