import { newBankImport } from '@glife/domain/openfinance';
import { describe, expect, it, vi } from 'vitest';

import { discardImport, launchImport } from '../src/features/finance/hooks/bankImportActions';
import type { EntryForm } from '../src/features/finance/hooks/useFinanceActions';

const U = '00000000-0000-4000-8000-000000000001';
const CONN = '00000000-0000-4000-8000-0000000000c1';
const ACC = '00000000-0000-4000-8000-0000000000a1';
const CAT = '00000000-0000-4000-8000-0000000000ca';
const TX = '00000000-0000-4000-8000-0000000000f1';

const imp = newBankImport({
  connection_id: CONN, link_id: null, provider_tx_id: 'p1', date: '2026-11-27', amount_cents: 4390, direction: 'debit',
  description_raw: 'PAG*JOSEDASILVA', merchant_key: 'PAG*JOSEDASILVA', provider_category: null, installment_index: null, installment_count: null,
}, U);
const form: EntryForm = {
  type: 'expense', cents: 4390, description: 'Padaria do José', categoryId: CAT, accountId: ACC, toAccountId: null,
  installments: 1, date: '2026-11-27', planned: false, repeat: null,
};

function deps(over: Partial<Parameters<typeof launchImport>[0]> = {}) {
  return {
    createEntry: vi.fn(async () => ({ txIds: [TX], recurrenceId: null })),
    discardEntry: vi.fn(async () => undefined),
    resolve: vi.fn(async () => undefined),
    reopen: vi.fn(async () => undefined),
    upsertRule: vi.fn(async () => undefined),
    ...over,
  };
}

describe('lançar da fila', () => {
  it('marca a importação como lançada com o id criado e lembra a categoria', async () => {
    const d = deps();
    await launchImport(d, imp, { txIds: [TX], recurrenceId: null }, form, true);
    expect(d.resolve).toHaveBeenCalledWith(imp.id, 'launched', TX);
    expect(d.upsertRule).toHaveBeenCalledWith('PAG*JOSEDASILVA', CAT, 'Padaria do José');
  });

  it('sem "Lembrar" não grava regra', async () => {
    const d = deps();
    await launchImport(d, imp, { txIds: [TX], recurrenceId: null }, form, false);
    expect(d.upsertRule).not.toHaveBeenCalled();
  });

  it('falha ao lembrar: desfaz o lançamento e devolve a movimentação à fila', async () => {
    const d = deps({ upsertRule: vi.fn(async () => { throw new Error('regra'); }) });
    await expect(launchImport(d, imp, { txIds: [TX], recurrenceId: null }, form, true)).rejects.toThrow('regra');
    expect(d.discardEntry).toHaveBeenCalledWith({ txIds: [TX], recurrenceId: null });
    expect(d.reopen).toHaveBeenCalledWith(imp.id);
  });

  it('falha ao marcar (já resolvida em outro aparelho): desfaz o lançamento sem reabrir', async () => {
    const d = deps({ resolve: vi.fn(async () => { throw new Error('conflict'); }) });
    await expect(launchImport(d, imp, { txIds: [TX], recurrenceId: null }, form, true)).rejects.toThrow('conflict');
    expect(d.discardEntry).toHaveBeenCalled();
    expect(d.reopen).not.toHaveBeenCalled();
  });

  it('desfazer remove o lançamento e reabre a movimentação', async () => {
    const d = deps();
    const undo = await launchImport(d, imp, { txIds: [TX], recurrenceId: null }, form, false);
    await undo();
    expect(d.discardEntry).toHaveBeenCalledWith({ txIds: [TX], recurrenceId: null });
    expect(d.reopen).toHaveBeenCalledWith(imp.id);
  });
});

describe('descartar da fila', () => {
  it('descarta e o desfazer reabre', async () => {
    const d = deps();
    const undo = await discardImport(d, imp);
    expect(d.resolve).toHaveBeenCalledWith(imp.id, 'discarded', null);
    await undo();
    expect(d.reopen).toHaveBeenCalledWith(imp.id);
  });
});
