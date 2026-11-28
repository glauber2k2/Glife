import { describe, expect, it } from 'vitest';

import type { PlannedItem } from '../../finance/overview.ts';
import type { Category } from '../../finance/model.ts';
import { newBankImport, newMerchantRule, type BankImport } from '../model.ts';
import { findExistingInstallment, matchPlanned, prefillFromImport, suggestCategory } from '../rules.ts';

const U = '00000000-0000-4000-8000-000000000001';
const CONN = '00000000-0000-4000-8000-0000000000c1';
const NU = '00000000-0000-4000-8000-00000000a001';
const OTHER = '00000000-0000-4000-8000-00000000a002';
const CARD = '00000000-0000-4000-8000-00000000a003';

function imp(over: Partial<BankImport> = {}): BankImport {
  return {
    ...newBankImport({
      connection_id: CONN, link_id: null, provider_tx_id: 'p', date: '2026-11-28', amount_cents: 2190, direction: 'debit',
      description_raw: 'SPOTIFY', merchant_key: 'SPOTIFY', provider_category: null, installment_index: null, installment_count: null,
    }, U),
    ...over,
  };
}
let n = 0;
function planned(over: Partial<PlannedItem> = {}): PlannedItem {
  n += 1;
  return {
    key: `k${n}`, transactionId: null, recurrenceId: null, occurrenceDate: null, type: 'expense', account_id: NU, to_account_id: null,
    category_id: null, description: 'Spotify Família', amount_cents: 2190, date: '2026-11-25', installment_index: null, installment_count: null,
    ...over,
  };
}
function cat(name: string, kind: 'expense' | 'income' = 'expense', archived = false): Category {
  return {
    id: `00000000-0000-4000-8000-${String(name.length).padStart(4, '0')}${name.charCodeAt(0).toString(16).padStart(8, '0')}`,
    user_id: U, created_at: '2026-11-01T00:00:00Z', updated_at: '2026-11-01T00:00:00Z', deleted_at: null,
    name, kind, color: 'sage', icon: 'tag', archived, sort_order: 0,
  };
}
const MERCADO = cat('Mercado');
const SAUDE = cat('Saúde');
const SALARIO = cat('Salário', 'income');
const TRANSP = cat('Transporte');
const CATS = [MERCADO, SAUDE, SALARIO, TRANSP];

describe('matchPlanned', () => {
  it('valor exato, mesma conta, 3 dias depois → auto', () => {
    const item = planned();
    expect(matchPlanned(imp(), NU, [item], [])).toEqual({ kind: 'auto', item });
  });
  it('5 dias ainda vale; 6 dias de distância → none', () => {
    expect(matchPlanned(imp({ date: '2026-11-30' }), NU, [planned()], []).kind).toBe('auto');
    expect(matchPlanned(imp({ date: '2026-12-01' }), NU, [planned()], []).kind).toBe('none');
  });
  it('dois previstos exatos → suggest (nunca auto)', () => {
    expect(matchPlanned(imp(), NU, [planned(), planned({ date: '2026-11-27' })], []).kind).toBe('suggest');
  });
  it('R$ 3 a mais em R$ 119,90 → suggest; 20 % a mais → none', () => {
    expect(matchPlanned(imp({ amount_cents: 12290 }), NU, [planned({ amount_cents: 11990 })], []).kind).toBe('suggest');
    expect(matchPlanned(imp({ amount_cents: 14390 }), NU, [planned({ amount_cents: 11990 })], []).kind).toBe('none');
  });
  it('outra conta ou sentido oposto → none', () => {
    expect(matchPlanned(imp(), OTHER, [planned()], []).kind).toBe('none');
    expect(matchPlanned(imp({ direction: 'credit' }), NU, [planned()], []).kind).toBe('none');
  });
  it('entrada casa com receita prevista', () => {
    const item = planned({ type: 'income', amount_cents: 120000 });
    expect(matchPlanned(imp({ direction: 'credit', amount_cents: 120000 }), NU, [item], [])).toEqual({ kind: 'auto', item });
  });
  it('transferência prevista que sai da conta casa com débito', () => {
    const item = planned({ type: 'transfer', to_account_id: OTHER, amount_cents: 50000 });
    expect(matchPlanned(imp({ amount_cents: 50000 }), NU, [item], []).kind).toBe('auto');
  });
  it('débito na conta pagadora igual ao restante de uma fatura → invoice', () => {
    expect(matchPlanned(imp({ amount_cents: 178110 }), NU, [], [{ cardId: CARD, month: '2026-12', remaining: 178110, paymentAccountId: NU }]))
      .toEqual({ kind: 'invoice', cardId: CARD, month: '2026-12' });
  });
  it('duas faturas com o mesmo restante → none', () => {
    const inv = [{ cardId: CARD, month: '2026-12' as const, remaining: 1000, paymentAccountId: NU }, { cardId: OTHER, month: '2026-12' as const, remaining: 1000, paymentAccountId: NU }];
    expect(matchPlanned(imp({ amount_cents: 1000 }), NU, [], inv).kind).toBe('none');
  });
});

describe('suggestCategory', () => {
  it('regra aprendida vence a sugestão do banco', () => {
    const rule = newMerchantRule({ merchant_key: 'SPOTIFY', category_id: SAUDE.id, description: 'Spotify' }, U);
    expect(suggestCategory(imp({ provider_category: 'Groceries' }), [rule], CATS)).toEqual({ categoryId: SAUDE.id, source: 'learned' });
  });
  it('sem regra usa o mapa da categoria da Pluggy', () => {
    expect(suggestCategory(imp({ provider_category: 'Groceries' }), [], CATS)).toEqual({ categoryId: MERCADO.id, source: 'bank' });
    expect(suggestCategory(imp({ provider_category: 'Taxi and ride-hailing' }), [], CATS)).toEqual({ categoryId: TRANSP.id, source: 'bank' });
  });
  it('categoria arquivada, apagada ou de receita num gasto não é sugerida', () => {
    expect(suggestCategory(imp({ provider_category: 'Groceries' }), [], [cat('Mercado', 'expense', true)]).categoryId).toBeNull();
    const rule = newMerchantRule({ merchant_key: 'SPOTIFY', category_id: SALARIO.id, description: '' }, U);
    expect(suggestCategory(imp(), [rule], CATS)).toEqual({ categoryId: null, source: null });
  });
});

describe('prefillFromImport', () => {
  const link = { account_id: CARD } as const;
  it('parcela 1 de 10 vira 10 parcelas; parcela 3 vira 1', () => {
    expect(prefillFromImport(imp({ installment_index: 1, installment_count: 10 }), link, [], CATS).installments).toBe(10);
    expect(prefillFromImport(imp({ installment_index: 3, installment_count: 10 }), link, [], CATS).installments).toBe(1);
  });
  it('preenche tipo, valor, conta, data e nome legível', () => {
    const p = prefillFromImport(imp({ description_raw: 'UBER *TRIP HELP.UBER.COM', merchant_key: 'UBER', amount_cents: 2730 }), link, [], CATS);
    expect(p).toEqual(expect.objectContaining({ type: 'expense', cents: 2730, accountId: CARD, date: '2026-11-28', description: 'Uber', raw: 'UBER *TRIP HELP.UBER.COM', merchantKey: 'UBER' }));
  });
  it('descrição aprendida vence o nome legível; entrada vira receita', () => {
    const rule = newMerchantRule({ merchant_key: 'SPOTIFY', category_id: null, description: 'Spotify Família' }, U);
    expect(prefillFromImport(imp(), null, [rule], CATS).description).toBe('Spotify Família');
    expect(prefillFromImport(imp({ direction: 'credit' }), null, [], CATS)).toEqual(expect.objectContaining({ type: 'income', accountId: null }));
  });
});

describe('findExistingInstallment', () => {
  const tx = (over: Record<string, unknown> = {}) => ({ id: 'tx-3', account_id: CARD, installment_index: 3, installment_count: 10, amount_cents: 8990, deleted_at: null, ...over });
  const parc = (index: number) => imp({ installment_index: index, installment_count: 10, amount_cents: 8990 });

  it('parcela 3 de 10 acha a parcela já lançada no cartão (aceita 1 centavo de arredondamento)', () => {
    expect(findExistingInstallment(parc(3), CARD, [tx()])?.id).toBe('tx-3');
    expect(findExistingInstallment(parc(3), CARD, [tx({ amount_cents: 8989 })])?.id).toBe('tx-3');
  });
  it('parcela 1 é compra nova; outra conta, total diferente ou apagada não contam', () => {
    expect(findExistingInstallment(parc(1), CARD, [tx({ installment_index: 1 })])).toBeNull();
    expect(findExistingInstallment(parc(3), NU, [tx()])).toBeNull();
    expect(findExistingInstallment(parc(3), CARD, [tx({ installment_count: 12 })])).toBeNull();
    expect(findExistingInstallment(parc(3), CARD, [tx({ deleted_at: '2026-11-01T00:00:00Z' })])).toBeNull();
  });
  it('duas iguais: não escolhe sozinho', () => {
    expect(findExistingInstallment(parc(3), CARD, [tx(), tx({ id: 'tx-x' })])).toBeNull();
  });
});
