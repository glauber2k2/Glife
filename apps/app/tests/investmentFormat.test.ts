import { describe, expect, it } from 'vitest';

import { assetCode, assetSubName, assetTitle, maturityText, ofName, dayTime, parseQuantity, pctSigned, quantityText, shareText, unitsText } from '../src/features/finance/components/investmentFormat';

describe('textos de investimento', () => {
  it('percentual com sinal e duas casas', () => {
    expect(pctSigned(0.091571)).toBe('+9,16%');
    expect(pctSigned(-0.19686)).toBe('−19,69%');
    expect(pctSigned(0)).toBe('+0,00%');
    expect(pctSigned(12.3456)).toBe('+1.234,56%');
  });

  it('participação com uma casa', () => {
    expect(shareText(0.4123)).toBe('41,2%');
    expect(shareText(1)).toBe('100,0%');
  });

  it('quantidade sem zeros sobrando', () => {
    expect(quantityText(100 * 1e8)).toBe('100');
    expect(quantityText(12_345)).toBe('0,00012345');
    expect(quantityText(1_234_567 * 1e8 + 50_000_000)).toBe('1.234.567,5');
  });

  it('lê a quantidade digitada (vírgula ou ponto decimal; até 8 casas)', () => {
    expect(parseQuantity('100')).toBe(100 * 1e8);
    expect(parseQuantity('0,00012345')).toBe(12_345);
    expect(parseQuantity('0.5')).toBe(50_000_000);
    expect(parseQuantity('1.234,5')).toBe(123_450_000_000);
    expect(parseQuantity('0.123')).toBe(12_300_000);
    expect(parseQuantity('0.001')).toBe(100_000);
    expect(parseQuantity('1.500')).toBe(1_500 * 1e8);
    expect(parseQuantity('0,000000001')).toBeNull();
    expect(parseQuantity('')).toBeNull();
    expect(parseQuantity('0')).toBeNull();
    expect(parseQuantity('abc')).toBeNull();
  });

  it('dia e hora locais da cotação', () => {
    const at = new Date(2026, 10, 25, 9, 7).toISOString();
    expect(dayTime(at)).toBe('25/11 às 09:07');
    expect(dayTime('2026-11-25 12:07:00+00')).toMatch(/^25\/11 às \d\d:07$/);
  });
});

describe('prazo do vencimento', () => {
  it.each([
    [0, 'hoje'],
    [1, 'amanhã'],
    [12, 'daqui a 12 dias'],
    [75, 'daqui a 2 meses'],
    [365, 'daqui a 1 ano'],
    [800, 'daqui a 2 anos'],
    [-1, 'venceu ontem'],
    [-9, 'venceu há 9 dias'],
  ])('%i dias → %s', (days, text) => expect(maturityText(days)).toBe(text));
});

describe('quantidade com a unidade', () => {
  it.each([
    [30e8, 'reits', 'HGLG11', '30 cotas'],
    [1e8, 'stocks', 'ITSA4', '1 cota'],
    [1_230_000, 'crypto', 'bitcoin', '0,0123 BTC'],
    [5e8, 'crypto', 'moeda-rara', '5 un.'],
  ] as const)('%i de %s → %s', (units, kind, quote_symbol, text) => expect(unitsText(units, { kind, quote_symbol })).toBe(text));
});

it('"do" ou "da" conforme o começo do nome', () => {
  expect(['CDB Nubank', 'LCI Caixa', 'Conta corrente', 'Itaú'].map(ofName)).toEqual(['do CDB Nubank', 'da LCI Caixa', 'da Conta corrente', 'do Itaú']);
});

describe('código e título do ativo', () => {
  it.each([
    ['stocks', ' petr4 ', 'PETR4'],
    ['reits', 'MXRF11', 'MXRF11'],
    ['crypto', 'bitcoin', 'BTC'],
    ['crypto', 'pepe', null],
    ['fixed_income', 'X', null],
    ['stocks', null, null],
    ['stocks', '  ', null],
  ] as const)('%s %s → %s', (kind, quote_symbol, code) => expect(assetCode({ kind, quote_symbol })).toBe(code));

  it('título é o código; sem código, o nome', () => {
    expect(assetTitle({ kind: 'stocks', quote_symbol: 'PETR4', name: 'Petrobras PN' })).toBe('PETR4');
    expect(assetTitle({ kind: 'crypto', quote_symbol: 'pepe', name: 'Pepe' })).toBe('Pepe');
    expect(assetTitle({ kind: 'treasury', quote_symbol: null, name: 'Tesouro Selic 2029' })).toBe('Tesouro Selic 2029');
  });
});

describe('nome abaixo do código', () => {
  it.each([
    ['stocks', 'PETR4', 'Petrobras PN', 'Petrobras PN'],
    ['stocks', 'PETR4', 'petr4', null],
    ['treasury', null, 'Tesouro Selic', null],
  ] as const)('%s %s %s → %s', (kind, quote_symbol, name, sub) => expect(assetSubName({ kind, quote_symbol, name })).toBe(sub));
});
