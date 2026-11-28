import { describe, expect, it } from 'vitest';

import { applyBankImportPatch, newBankConnection, newBankImport, newMerchantRule } from '../model.ts';

const U = '00000000-0000-4000-8000-000000000001';
const C = '00000000-0000-4000-8000-0000000000c1';

const imp = () => newBankImport({
  connection_id: C, link_id: null, provider_tx_id: 'p1', date: '2026-11-28', amount_cents: 4390, direction: 'debit',
  description_raw: 'PAG*JOSE', merchant_key: 'PAG*JOSE', provider_category: null, installment_index: null, installment_count: null,
}, U);

describe('modelos do Open Finance', () => {
  it('conexão nasce ativa e recusa status desconhecido e itemId vazio', () => {
    const c = newBankConnection({ item_id: 'item-1', bank_name: 'Nubank', import_from: '2026-11-28' }, U);
    expect(c.status).toBe('active');
    expect(c.provider).toBe('pluggy');
    expect(() => newBankConnection({ item_id: '', bank_name: 'Nubank', import_from: '2026-11-28' }, U)).toThrow();
    expect(() => newBankConnection({ item_id: 'i', bank_name: 'N', import_from: '2026-11-28', status: 'x' as never }, U)).toThrow();
  });

  it('importação nasce pendente e exige parcela completa', () => {
    expect(imp().status).toBe('pending');
    expect(() => applyBankImportPatch(imp(), { installment_index: 2 })).toThrow();
    expect(applyBankImportPatch(imp(), { installment_index: 1, installment_count: 3 }).installment_count).toBe(3);
  });

  it('valor precisa ser positivo', () => {
    expect(() => applyBankImportPatch(imp(), { amount_cents: 0 })).toThrow();
  });

  it('regra de categoria guarda a chave', () => {
    expect(newMerchantRule({ merchant_key: 'UBER', category_id: null, description: 'Uber' }, U).merchant_key).toBe('UBER');
    expect(() => newMerchantRule({ merchant_key: '', category_id: null, description: '' }, U)).toThrow();
  });
});
