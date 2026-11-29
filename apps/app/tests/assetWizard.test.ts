import { describe, expect, it } from 'vitest';

import {
  ASSET_STEPS,
  balanceAfter,
  changeAssetKind,
  clearPickedAsset,
  firstMovement,
  incompleteAssetStep,
  isAuto,
  missingMessage,
  stepReady,
  totalCents,
  pickMarketAsset,
  type AssetDraft,
} from '../src/features/finance/components/assetWizard';

const draft = (patch: Partial<AssetDraft> = {}): AssetDraft => ({
  purchaseDateText: '29/11/2026',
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

describe('trocar a seleção do ativo', () => {
  const selected = draft({ kind: 'stocks', symbol: 'PETR4', name: 'Petrobras', pickedName: 'Petrobras', priceCents: 10000, unitPriceCents: 10000, qtyText: '2' });

  it('trocar o papel descarta o preço anterior e usa a nova cotação no aporte', () => {
    const cleared = clearPickedAsset(selected);
    expect(cleared.qtyText).toBe('');
    expect(cleared.unitPriceCents).toBeNull();
    const picked = pickMarketAsset(cleared, { symbol: 'ITSA4', name: 'Itaúsa', priceE8: 1000000000 });
    expect(firstMovement({ ...picked, qtyText: '2', mode: 'holding' })?.investedCents).toBe(2000);
  });

  it('trocar de ação para FII exige uma nova escolha mesmo com o mesmo provedor', () => {
    const changed = changeAssetKind(selected, 'reits');
    expect(changed.symbol).toBe('');
    expect(changed.pickedName).toBeNull();
    expect(stepReady('asset', changed)).toBe(false);
    expect(totalCents(changed)).toBe(0);
  });

  it('manter o mesmo tipo preserva os dados digitados', () => {
    expect(changeAssetKind(selected, 'stocks')).toEqual(selected);
  });

  it('mudar entre tipos manuais limpa o investimento anterior', () => {
    const changed = changeAssetKind(draft({ kind: 'treasury', name: 'Tesouro Selic', investedCents: 40000, currentCents: 45000 }), 'fixed_income');
    expect(stepReady('asset', changed)).toBe(false);
    expect(totalCents(changed)).toBe(0);
    expect(changed.currentCents).toBeNull();
  });
});

describe('conferência antes de salvar o ativo', () => {
  const buying = draft({ kind: 'stocks', symbol: 'PETR4', qtyText: '2', unitPriceCents: 10000, accountId: 'a1' });

  it('volta a Quanto se a conta escolhida foi arquivada ou apagada durante a revisão', () => {
    expect(incompleteAssetStep(buying, ['a2'])).toBe('amount');
    expect(incompleteAssetStep(buying, [])).toBe('amount');
  });

  it('aceita a origem ainda disponível e o modo Já tenho escolhido pelo usuário', () => {
    expect(incompleteAssetStep(buying, ['a1'])).toBeNull();
    expect(incompleteAssetStep({ ...buying, mode: 'holding', accountId: null }, [])).toBeNull();
  });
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
  it('salva a data histórica e o preço pago, independentemente da cotação de hoje', () => {
    const d = draft({ purchaseDateText: '12/03/2024', qtyText: '10', unitPriceCents: 1500, priceCents: 2300, mode: 'holding' });
    expect(firstMovement(d)).toMatchObject({ date: '2024-03-12', investedCents: 15000, accountId: null });
  });
  it('não permite concluir com data inexistente ou incompleta', () => {
    for (const purchaseDateText of ['31/02/2024', '12/03', '']) {
      const d = draft({ purchaseDateText, qtyText: '10', unitPriceCents: 1500, mode: 'holding' });
      expect(stepReady('amount', d)).toBe(false);
      expect(missingMessage('amount', d)).toBe('Informe uma data de compra válida');
    }
  });
  const today = '2026-11-29';
  it('automático: cotas × 10⁸ e total', () => {
    expect(firstMovement(draft({ qtyText: '120', unitPriceCents: 3588, accountId: 'a1' }))).toEqual({
      investedCents: 430560,
      quantity: 120 * 100_000_000,
      date: today,
      accountId: 'a1',
    });
  });
  it('já tenho: sem conta', () => {
    expect(firstMovement(draft({ qtyText: '120', unitPriceCents: 3588, accountId: 'a1', mode: 'holding' }))?.accountId).toBeNull();
  });
  it('manual: valor aplicado e valor de hoje', () => {
    expect(firstMovement(draft({ kind: 'treasury', investedCents: 250000, currentCents: 260000, mode: 'holding' }))).toEqual({
      investedCents: 250000,
      currentCents: 260000,
      date: today,
      accountId: null,
    });
  });
  it('sem total não há aporte', () => {
    expect(firstMovement(draft())).toBeUndefined();
  });
});
