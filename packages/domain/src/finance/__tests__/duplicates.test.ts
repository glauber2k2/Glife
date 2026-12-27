import { describe, expect, it } from 'vitest';

import { splitDuplicateMovements, splitDuplicateTransactions } from '../duplicates.ts';
import { newInvestmentMovement } from '../investments.ts';
import { newTransaction, type TransactionDraft } from '../model.ts';

const USER = '00000000-0000-4000-8000-00000000000a';
const A = '00000000-0000-4000-8000-0000000000a1';
const B = '00000000-0000-4000-8000-0000000000b1';
const ASSET = '00000000-0000-4000-8000-0000000000c1';
const ASSET2 = '00000000-0000-4000-8000-0000000000c2';
const tx = (over: Partial<TransactionDraft> = {}) => newTransaction({ type: 'expense', amount_cents: 500, date: '2026-12-01', account_id: A, ...over }, USER);
const mov = (over: object = {}) => newInvestmentMovement({ asset_id: ASSET, kind: 'income', amount_cents: 500, date: '2026-12-01', ...over }, USER);
const dup = (r: { duplicates: { index: number; existing: { id: string } }[] }) => r.duplicates.map((d) => [d.index, d.existing.id]);

describe('lançamentos repetidos', () => {
  it('mesma conta, data, valor e direção = repetido; qualquer diferença = novo', () => {
    const old = tx();
    const news = [tx(), tx({ amount_cents: 501 }), tx({ date: '2026-12-02' }), tx({ account_id: B }), tx({ type: 'income' })];
    const r = splitDuplicateTransactions(news, [old], []);
    expect(dup(r)).toEqual([[0, old.id]]);
    expect(r.fresh).toEqual([1, 2, 3, 4]);
  });

  it('conta por quantidade: dois iguais no mesmo envio entram os dois; com um já gravado, só um entra', () => {
    expect(splitDuplicateTransactions([tx(), tx()], [], []).fresh).toEqual([0, 1]);
    expect(splitDuplicateTransactions([tx(), tx()], [tx()], []).fresh).toEqual([1]);
  });

  it('transferência já lançada aparece no extrato dos dois lados', () => {
    const old = tx({ type: 'transfer', to_account_id: B });
    expect(splitDuplicateTransactions([tx({ type: 'income', account_id: B })], [old], []).duplicates).toHaveLength(1);
    expect(splitDuplicateTransactions([tx()], [old], []).duplicates).toHaveLength(1);
    expect(splitDuplicateTransactions([tx({ account_id: B })], [old], []).duplicates).toHaveLength(0);
  });

  it('previsto conta; pulado, excluído e ajuste de saldo não', () => {
    expect(splitDuplicateTransactions([tx()], [tx({ status: 'planned' })], []).duplicates).toHaveLength(1);
    const ignored = [tx({ status: 'skipped' }), { ...tx(), deleted_at: '2026-12-02T00:00:00.000Z' }, tx({ is_adjustment: true })];
    expect(splitDuplicateTransactions([tx()], ignored, []).duplicates).toHaveLength(0);
  });

  it('provento, aporte e resgate com conta já entram no saldo dela', () => {
    const paid = mov({ account_id: A });
    expect(dup(splitDuplicateTransactions([tx({ type: 'income' })], [], [paid]))).toEqual([[0, paid.id]]);
    expect(splitDuplicateTransactions([tx()], [], [mov({ kind: 'contribution', account_id: A })]).duplicates).toHaveLength(1);
    expect(splitDuplicateTransactions([tx({ type: 'income' })], [], [mov()]).duplicates).toHaveLength(0);
  });
});

describe('movimentos repetidos', () => {
  it('mesmo ativo, tipo, data e valor = repetido, com ou sem conta; outro ativo = novo', () => {
    const old = mov();
    const r = splitDuplicateMovements([mov({ account_id: A }), mov({ asset_id: ASSET2, account_id: A })], [], [old]);
    expect(dup(r)).toEqual([[0, old.id]]);
    expect(r.fresh).toEqual([1]);
  });

  it('dois ativos pagam o mesmo valor no mesmo dia: não se confundem', () => {
    expect(splitDuplicateMovements([mov({ asset_id: ASSET2, account_id: A })], [], [mov({ account_id: A })]).duplicates).toHaveLength(0);
  });

  it('crédito já lançado pelo extrato na mesma conta = repetido', () => {
    const credit = tx({ type: 'income' });
    const r = splitDuplicateMovements([mov({ account_id: A })], [credit], []);
    expect(r.duplicates[0]!.existing).toEqual({ kind: 'transaction', id: credit.id });
    expect(splitDuplicateMovements([mov()], [credit], []).duplicates).toHaveLength(0);
  });
});
