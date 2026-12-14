import { QTY_SCALE } from '@glife/domain/finance';
import { describe, expect, it } from 'vitest';

import { highlightParts, initialSuggestions, ownedAsset, kindForMarketType, moveActive, totalAtPrice, typedSymbol, typesForKind } from '../src/features/finance/components/symbolSearch';

describe('destaque do trecho digitado', () => {
  it('acha sem acento e sem caixa, mantendo o texto original', () => {
    expect(highlightParts('CSHG Logística', 'logis')).toEqual([
      { text: 'CSHG ', hit: false },
      { text: 'Logís', hit: true },
      { text: 'tica', hit: false },
    ]);
    expect(highlightParts('Itaú Unibanco', 'ITAU')).toEqual([
      { text: 'Itaú', hit: true },
      { text: ' Unibanco', hit: false },
    ]);
  });

  it('sem casamento, um pedaço só', () => {
    expect(highlightParts('Bitcoin', 'eth')).toEqual([{ text: 'Bitcoin', hit: false }]);
  });
});

describe('setas do teclado', () => {
  it('desce e sobe dando a volta', () => {
    expect(moveActive(0, 3, 'down')).toBe(1);
    expect(moveActive(2, 3, 'down')).toBe(0);
    expect(moveActive(0, 3, 'up')).toBe(2);
    expect(moveActive(-1, 3, 'down')).toBe(0);
    expect(moveActive(0, 0, 'down')).toBe(-1);
  });
});

describe('tipo do ativo e da busca', () => {
  it('ação e FII buscam na B3 inteira (código exato não diz o tipo); cripto busca cripto', () => {
    expect(typesForKind('stocks')).toEqual(['stock', 'reit']);
    expect(typesForKind('reits')).toEqual(['reit', 'stock']);
    expect(typesForKind('crypto')).toEqual(['crypto']);
    expect(typesForKind('treasury')).toEqual([]);
  });

  it('item do ranking abre o formulário no tipo certo', () => {
    expect(kindForMarketType('stock')).toBe('stocks');
    expect(kindForMarketType('reit')).toBe('reits');
    expect(kindForMarketType('crypto')).toBe('crypto');
  });
});

describe('aporte pelo preço de hoje', () => {
  it('cotas × preço, em centavos', () => {
    expect(totalAtPrice(10 * QTY_SCALE, 1085 * 1_000_000)).toBe(10850);
    expect(totalAtPrice(Math.round(0.0123 * QTY_SCALE), 48_991_300 * 1_000_000)).toBe(602593);
    expect(totalAtPrice(null, 1)).toBeNull();
    expect(totalAtPrice(10, null)).toBeNull();
  });
});

describe('código digitado sem escolher sugestão', () => {
  it('B3: vale se tiver o formato do código (ETF, BDR, offline)', () => {
    expect(typedSymbol(' bova11 ', 'brapi')).toBe('BOVA11');
    expect(typedSymbol('AAPL34', 'brapi')).toBe('AAPL34');
    expect(typedSymbol('it', 'brapi')).toBeNull();
    expect(typedSymbol('Itaú Unibanco', 'brapi')).toBeNull();
  });

  it('cripto precisa escolher na lista (o id da CoinGecko não é o que se digita)', () => {
    expect(typedSymbol('bitcoin', 'coingecko')).toBeNull();
  });
});

describe('sugestões ao tocar na busca, antes de digitar', () => {
  const mine = [
    { name: 'Itaúsa', kind: 'stocks' as const, quote_symbol: 'ITSA4' },
    { name: 'CSHG Logística', kind: 'reits' as const, quote_symbol: 'HGLG11' },
    { name: 'Bitcoin', kind: 'crypto' as const, quote_symbol: 'bitcoin' },
    { name: 'Tesouro Selic', kind: 'treasury' as const, quote_symbol: null },
  ];

  it('B3: seus ativos da B3 primeiro e os mais buscados sem repetir', () => {
    const groups = initialSuggestions('stocks', mine);
    expect(groups.map((g) => g.title)).toEqual(['Seus ativos', 'Mais buscados']);
    expect(groups[0]!.items.map((i) => i.ticker)).toEqual(['ITSA4', 'HGLG11']);
    expect(groups[1]!.items.map((i) => i.ticker)).toEqual(['PETR4', 'ITUB4', 'VALE3', 'KNRI11']);
    expect(groups[1]!.items.every((i) => i.source === 'brapi' && i.priceE8 === null)).toBe(true);
  });

  it('FII: os fundos imobiliários vêm primeiro nos mais buscados', () => {
    expect(initialSuggestions('reits', [])[0]!.items.map((i) => i.ticker)).toEqual(['KNRI11', 'MXRF11', 'XPML11', 'PETR4']);
  });

  it('cripto: só moedas, com a sigla como código visível', () => {
    const groups = initialSuggestions('crypto', mine);
    expect(groups[0]!.items).toEqual([expect.objectContaining({ source: 'coingecko', symbol: 'bitcoin', ticker: 'BITCOIN', name: 'Bitcoin', type: 'crypto' })]);
    expect(groups[1]!.items.map((i) => i.symbol)).toEqual(['ethereum', 'solana', 'tether']);
  });

  it('tipo manual não tem sugestões; sem ativos, só os mais buscados', () => {
    expect(initialSuggestions('treasury', mine)).toEqual([]);
    expect(initialSuggestions('stocks', []).map((g) => g.title)).toEqual(['Mais buscados']);
  });
});

describe('ativo que você já tem', () => {
  const mine = [
    { id: 'a', kind: 'reits', quote_symbol: 'PMLL11', deleted_at: null },
    { id: 'b', kind: 'crypto', quote_symbol: 'bitcoin', deleted_at: null },
    { id: 'c', kind: 'stocks', quote_symbol: 'PETR4', deleted_at: '2026-12-01T00:00:00Z' },
    { id: 'd', kind: 'fixed_income', quote_symbol: null, deleted_at: null },
  ] as const;
  it.each([
    ['brapi', 'pmll11', 'a'],
    ['brapi', ' PMLL11 ', 'a'],
    ['coingecko', 'bitcoin', 'b'],
    ['brapi', 'bitcoin', null],
    ['brapi', 'PETR4', null],
    ['brapi', '', null],
  ] as const)('%s %s → %s', (source, symbol, id) => expect(ownedAsset(mine, source, symbol)?.id ?? null).toBe(id));
});
