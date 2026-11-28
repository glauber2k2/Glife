import { newBankConnection, newBankImport, newMerchantRule } from '@glife/domain/openfinance';
import { describe, expect, it } from 'vitest';

import { reviewSummary } from '../src/features/finance/components/bankReviewSummary';

const U = '00000000-0000-4000-8000-000000000001';
const CAT = '00000000-0000-4000-8000-0000000000ca';

const conn = { ...newBankConnection({ item_id: 'i', bank_name: 'Nubank', import_from: '2026-11-28' }, U), last_sync_at: '2026-11-28T09:12:00.000Z' };
const imp = (key: string) => newBankImport({
  connection_id: conn.id, link_id: null, provider_tx_id: key, date: '2026-11-28', amount_cents: 100, direction: 'debit',
  description_raw: key, merchant_key: key, provider_category: null, installment_index: null, installment_count: null,
}, U);

describe('resumo da fila para os blocos', () => {
  it('fila vazia não mostra bloco', () => {
    expect(reviewSummary({ pending: [], connections: [conn], rules: [], categories: [] })).toBeNull();
  });

  it('conta, nome do banco e quantas já têm categoria', () => {
    const rule = newMerchantRule({ merchant_key: 'UBER', category_id: CAT, description: 'Uber' }, U);
    const categories = [{ id: CAT, user_id: U, created_at: '', updated_at: '', deleted_at: null, name: 'Transporte', kind: 'expense' as const, color: 'steel' as const, icon: 'car', archived: false, sort_order: 0 }];
    const s = reviewSummary({ pending: [imp('UBER'), imp('X')], connections: [conn], rules: [rule], categories });
    expect(s).toEqual({ count: 2, bankName: 'Nubank', withSuggestion: 1, lastSync: '2026-11-28T09:12:00.000Z' });
  });

  it('mais de um banco vira "banco"', () => {
    const other = newBankConnection({ item_id: 'j', bank_name: 'Inter', import_from: '2026-11-28' }, U);
    expect(reviewSummary({ pending: [imp('A')], connections: [conn, other], rules: [], categories: [] })?.bankName).toBe('banco');
  });
});
