import { describe, expect, it } from 'vitest';

import { EMPTY_TERMS, termsFields, termsOfAsset, termsOk } from '@/features/finance/components/assetTerms';

const filled = { rate: ' 110% do CDI ', maturity: '15/03/2027', liquidity: 'same_day' as const };
const nothing = { maturity_date: null, rate_label: null, liquidity: null };

describe('prazo e taxa do ativo', () => {
  it('grava o que foi preenchido nos ativos manuais', () => {
    expect(termsFields('fixed_income', filled)).toEqual({ maturity_date: '2027-03-15', rate_label: '110% do CDI', liquidity: 'same_day' });
  });
  it('tudo é opcional', () => {
    expect(termsFields('fixed_income', EMPTY_TERMS)).toEqual(nothing);
  });
  it('ativo com cotação automática não guarda prazo nem taxa', () => {
    expect(termsFields('stocks', filled)).toEqual(nothing);
  });
  it('data pela metade impede salvar, em vez de sumir em silêncio', () => {
    expect(termsOk('treasury', { ...filled, maturity: '15/03' })).toBe(false);
    expect(termsOk('treasury', EMPTY_TERMS)).toBe(true);
    expect(termsOk('crypto', { ...filled, maturity: '15/03' })).toBe(true);
  });
  it('abre a edição com o que está gravado', () => {
    expect(termsOfAsset({ maturity_date: '2027-03-15', rate_label: null, liquidity: 'd1' })).toEqual({ rate: '', maturity: '15/03/2027', liquidity: 'd1' });
  });
});
