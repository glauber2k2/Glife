import { describe, expect, it } from 'vitest';

import { mapPluggyAccount, mapPluggyTransaction, pluggyPage } from '../pluggy.ts';

const base = { id: 't', accountId: 'a', date: '2026-11-28T13:00:00.000Z', description: 'X', amount: 5, type: 'DEBIT' };

describe('mapPluggyTransaction', () => {
  it('compra no cartão vira débito em centavos, data local e parcelas', () => {
    const d = mapPluggyTransaction({
      id: 't1', accountId: 'a1', date: '2026-11-27T21:15:00.000Z', description: 'MAGALU*LOJA 0042', amount: 89.9, type: 'DEBIT',
      creditCardMetadata: { installmentNumber: 1, totalInstallments: 10 },
    });
    expect(d).toEqual(expect.objectContaining({
      provider_tx_id: 't1', provider_account_id: 'a1', amount_cents: 8990, direction: 'debit', date: '2026-11-27',
      installment_index: 1, installment_count: 10, merchant_key: 'MAGALU',
    }));
  });

  it('usa o dia de São Paulo, não o de UTC', () => {
    expect(mapPluggyTransaction({ ...base, date: '2026-11-28T01:30:00.000Z' })?.date).toBe('2026-11-27');
  });

  it('data sem hora (meia-noite UTC) fica no mesmo dia', () => {
    expect(mapPluggyTransaction({ ...base, date: '2026-11-28T00:00:00.000Z' })?.date).toBe('2026-11-28');
    expect(mapPluggyTransaction({ ...base, date: '2026-11-28T00:00:00Z' })?.date).toBe('2026-11-28');
  });

  it('valor negativo vira absoluto; CREDIT vira entrada', () => {
    const d = mapPluggyTransaction({ ...base, description: 'PIX RECEBIDO', amount: -1200, type: 'CREDIT' });
    expect(d?.direction).toBe('credit');
    expect(d?.amount_cents).toBe(120000);
  });

  it('arredonda centavos sem erro de ponto flutuante', () => {
    expect(mapPluggyTransaction({ ...base, amount: 19.99 })?.amount_cents).toBe(1999);
  });

  it('recusa formato inválido e valor zero', () => {
    expect(mapPluggyTransaction({ id: 1 })).toBeNull();
    expect(mapPluggyTransaction(null)).toBeNull();
    expect(mapPluggyTransaction({ ...base, amount: 0 })).toBeNull();
  });

  it('parcela incompleta fica nula (campos juntos)', () => {
    const d = mapPluggyTransaction({ ...base, creditCardMetadata: { installmentNumber: 2 } });
    expect(d?.installment_index).toBeNull();
    expect(d?.installment_count).toBeNull();
  });

  it('corta textos longos e guarda a categoria da Pluggy', () => {
    const d = mapPluggyTransaction({ ...base, description: 'A'.repeat(400), category: 'Groceries' });
    expect(d?.description_raw.length).toBe(300);
    expect(d?.provider_category).toBe('Groceries');
  });

  it('Pix enviado usa o recebedor como chave', () => {
    const d = mapPluggyTransaction({ ...base, description: 'PIX ENVIADO MARIA S OLIVEIRA', paymentData: { receiver: { name: 'Maria S Oliveira' } } });
    expect(d?.merchant_key).toBe('MARIA S OLIVEIRA');
  });
});

describe('mapPluggyAccount', () => {
  it('CREDIT vira cartão com os últimos 4 dígitos', () => {
    expect(mapPluggyAccount({ id: 'c', type: 'CREDIT', subtype: 'CREDIT_CARD', name: 'Ultravioleta', number: '5162 **** **** 4821' }))
      .toEqual({ provider_account_id: 'c', kind: 'credit_card', name: 'Ultravioleta', number_hint: '4821' });
  });
  it('conta poupança e conta corrente', () => {
    expect(mapPluggyAccount({ id: 's', type: 'BANK', subtype: 'SAVINGS_ACCOUNT', name: 'Poupança', number: '0001/12345-6' })?.kind).toBe('savings');
    expect(mapPluggyAccount({ id: 'k', type: 'BANK', subtype: 'CHECKING_ACCOUNT', name: 'Conta', marketingName: 'NuConta' }))
      .toEqual({ provider_account_id: 'k', kind: 'checking', name: 'NuConta', number_hint: null });
  });
  it('recusa formato inválido', () => expect(mapPluggyAccount({ id: 'x' })).toBeNull());
});

describe('pluggyPage', () => {
  it('lê resultados e próxima página', () => {
    expect(pluggyPage({ results: [{ a: 1 }], next: '?after=x' })).toEqual({ results: [{ a: 1 }], next: '?after=x' });
    expect(pluggyPage({ results: [] })).toEqual({ results: [], next: null });
    expect(pluggyPage('lixo')).toEqual({ results: [], next: null });
  });
});
