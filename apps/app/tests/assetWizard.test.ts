import { describe, expect, it } from 'vitest';

import {
  ASSET_STEPS,
  balanceAfter,
  firstMovement,
  isAuto,
  missingMessage,
  stepReady,
  totalCents,
  type AssetDraft,
} from '../src/features/finance/components/assetWizard';

const draft = (patch: Partial<AssetDraft> = {}): AssetDraft => ({
  kind: 'stocks',
  symbol: '',
  pickedName: null,
  priceCents: null,
  name: '',
  institution: '',
  mode: 'buying',
  qtyText: '',
  unitPriceCents: null,
  investedCents: null,
  currentCents: null,
  accountId: null,
  ...patch,
});

describe('etapas do novo ativo', () => {
  it('tem 4 etapas numeradas', () => {
    expect(ASSET_STEPS).toEqual(['kind', 'asset', 'amount', 'review']);
  });

  it('ação, FII e cripto são automáticos; os outros, manuais', () => {
    expect(isAuto('stocks')).toBe(true);
    expect(isAuto('reits')).toBe(true);
    expect(isAuto('crypto')).toBe(true);
    expect(isAuto('treasury')).toBe(false);
    expect(isAuto(null)).toBe(false);
  });
});

describe('totalCents', () => {
  it('automático: quantidade × preço', () => {
    expect(totalCents(draft({ qtyText: '120', unitPriceCents: 3588 }))).toBe(430560);
  });
  it('cripto com fração', () => {
    expect(totalCents(draft({ kind: 'crypto', qtyText: '0,0123', unitPriceCents: 48991300 }))).toBe(602593);
  });
  it('automático sem quantidade ou preço vale 0', () => {
    expect(totalCents(draft({ qtyText: 'abc', unitPriceCents: 3588 }))).toBe(0);
    expect(totalCents(draft({ qtyText: '10', unitPriceCents: null }))).toBe(0);
  });
  it('manual: valor aplicado', () => {
    expect(totalCents(draft({ kind: 'treasury', investedCents: 250000 }))).toBe(250000);
    expect(totalCents(draft({ kind: 'treasury' }))).toBe(0);
  });
});

describe('stepReady', () => {
  it('tipo exige um tipo escolhido', () => {
    expect(stepReady('kind', draft({ kind: null }))).toBe(false);
    expect(stepReady('kind', draft())).toBe(true);
  });
  it('ativo automático exige código válido', () => {
    expect(stepReady('asset', draft({ symbol: 'ITSA4' }))).toBe(true);
    expect(stepReady('asset', draft({ symbol: '' }))).toBe(false);
    expect(stepReady('asset', draft({ kind: 'crypto', symbol: 'bitcoin' }))).toBe(true);
  });
  it('ativo manual exige nome com 2 letras', () => {
    expect(stepReady('asset', draft({ kind: 'treasury', name: 'T' }))).toBe(false);
    expect(stepReady('asset', draft({ kind: 'treasury', name: ' T ' }))).toBe(false);
    expect(stepReady('asset', draft({ kind: 'treasury', name: 'Tesouro Selic 2029' }))).toBe(true);
  });
  it('quanto: total > 0 e, comprando, uma conta', () => {
    const filled = { qtyText: '10', unitPriceCents: 1000 };
    expect(stepReady('amount', draft({ ...filled, mode: 'buying' }))).toBe(false);
    expect(stepReady('amount', draft({ ...filled, mode: 'buying', accountId: 'a1' }))).toBe(true);
    expect(stepReady('amount', draft({ ...filled, mode: 'holding' }))).toBe(true);
    expect(stepReady('amount', draft({ mode: 'holding' }))).toBe(false);
  });
});

describe('missingMessage', () => {
  it('diz o que falta em cada etapa', () => {
    expect(missingMessage('asset', draft())).toBe('Escolha um ativo da lista para continuar');
    expect(missingMessage('asset', draft({ kind: 'treasury', name: 'T' }))).toBe('Dê um nome com pelo menos 2 letras');
    expect(missingMessage('amount', draft())).toBe('Informe a quantidade e o preço');
    expect(missingMessage('amount', draft({ kind: 'treasury' }))).toBe('Informe o valor');
  });
  it('comprando sem conta pede a conta', () => {
    expect(missingMessage('amount', draft({ qtyText: '10', unitPriceCents: 1000 }))).toBe('Escolha a conta de onde sai o dinheiro');
  });
});

describe('balanceAfter', () => {
  it('saldo depois do aporte, negativo quando não cobre', () => {
    expect(balanceAfter(123000, draft({ qtyText: '120', unitPriceCents: 3588 }))).toEqual({ after: -307560, negative: true });
    expect(balanceAfter(500000, draft({ qtyText: '120', unitPriceCents: 3588 }))).toEqual({ after: 69440, negative: false });
  });
});

describe('firstMovement', () => {
  const today = '2026-11-29';
  it('automático: cotas × 10⁸ e total', () => {
    expect(firstMovement(draft({ qtyText: '120', unitPriceCents: 3588, accountId: 'a1' }), today)).toEqual({
      investedCents: 430560,
      quantity: 120 * 100_000_000,
      date: today,
      accountId: 'a1',
    });
  });
  it('já tenho: sem conta', () => {
    expect(firstMovement(draft({ qtyText: '120', unitPriceCents: 3588, accountId: 'a1', mode: 'holding' }), today)?.accountId).toBeNull();
  });
  it('manual: valor aplicado e valor de hoje', () => {
    expect(firstMovement(draft({ kind: 'treasury', investedCents: 250000, currentCents: 260000, mode: 'holding' }), today)).toEqual({
      investedCents: 250000,
      currentCents: 260000,
      date: today,
      accountId: null,
    });
  });
  it('sem total não há aporte', () => {
    expect(firstMovement(draft(), today)).toBeUndefined();
  });
});
