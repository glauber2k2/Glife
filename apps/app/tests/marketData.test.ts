import { newInvestmentAsset, newInvestmentMovement, type InvestmentAsset } from '@glife/domain/finance';
import type { MarketItem, PricePoint, QuoteKey } from '@glife/domain/quotes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createSearchController, marketRequests, priceBookOf, type MarketClient } from '../src/features/finance/data/marketData';

const USER = '11110000-0000-4000-8000-000000000001';
const item = (ticker: string): MarketItem => ({ source: 'brapi', symbol: ticker, ticker, name: ticker, type: 'stock', priceE8: 1, changeDay: 1, change30d: null, change1y: null, volume: 1 });

function fakeClient(o: { fail?: boolean; delays?: Record<string, number>; empty?: boolean } = {}) {
  const searched: string[] = [];
  const histories: QuoteKey[] = [];
  const client: MarketClient = {
    async history(key) {
      histories.push(key);
      if (o.fail) throw new Error('offline');
      return [{ date: '2026-11-27', closeE8: 1 }] as PricePoint[];
    },
    async market() {
      if (o.fail) throw new Error('offline');
      return o.empty ? [] : [item('A1')];
    },
    async search(q, types) {
      searched.push(types ? `${q}|${types.join(',')}` : q);
      await new Promise((r) => setTimeout(r, o.delays?.[q] ?? 0));
      if (o.fail) throw new Error('offline');
      return [item(q.toUpperCase())];
    },
  };
  return { client, searched, histories };
}

describe('busca com sugestões', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('digitando rápido faz um pedido só, 250 ms depois da última letra', async () => {
    const { client, searched } = fakeClient();
    const results: string[][] = [];
    const c = createSearchController({ client, onResult: (r) => results.push(r.items.map((x) => x.ticker)) });
    c.set('lo');
    await vi.advanceTimersByTimeAsync(100);
    c.set('log');
    await vi.advanceTimersByTimeAsync(100);
    c.set('logis');
    await vi.advanceTimersByTimeAsync(249);
    expect(searched).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(searched).toEqual(['logis']);
    await vi.runAllTimersAsync();
    expect(results.at(-1)).toEqual(['LOGIS']);
  });

  it('resposta atrasada de uma busca antiga é descartada', async () => {
    const { client } = fakeClient({ delays: { log: 1000, logis: 10 } });
    const results: string[][] = [];
    const c = createSearchController({ client, onResult: (r) => results.push(r.items.map((x) => x.ticker)) });
    c.set('log');
    await vi.advanceTimersByTimeAsync(300); // pedido de "log" saiu e demora
    c.set('logis');
    await vi.runAllTimersAsync();
    expect(results.filter((r) => r.length)).toEqual([['LOGIS']]);
  });

  it('menos de 2 letras limpa sem pedir; falha vira offline sem lançar', async () => {
    const ok = fakeClient();
    const results: { status: string; n: number }[] = [];
    const c = createSearchController({ client: ok.client, onResult: (r) => results.push({ status: r.status, n: r.items.length }) });
    c.set('l');
    await vi.runAllTimersAsync();
    expect(ok.searched).toEqual([]);
    expect(results.at(-1)).toEqual({ status: 'idle', n: 0 });

    const bad = fakeClient({ fail: true });
    const r2: string[] = [];
    const c2 = createSearchController({ client: bad.client, onResult: (r) => r2.push(r.status) });
    c2.set('itsa');
    await vi.runAllTimersAsync();
    expect(r2.at(-1)).toBe('offline');
  });
});

describe('busca com tipos', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('manda os tipos pedidos ao servidor', async () => {
    const { client, searched } = fakeClient();
    const c = createSearchController({ client, types: ['crypto'], onResult: () => undefined });
    c.set('btc');
    await vi.runAllTimersAsync();
    expect(searched).toEqual(['btc|crypto']);
  });
});

describe('o que a tela de Investimentos precisa do mercado', () => {
  const stock = (s: string): InvestmentAsset => newInvestmentAsset({ name: s, kind: 'stocks', quote_symbol: s }, USER);
  const manual = newInvestmentAsset({ name: 'CDB', kind: 'fixed_income' }, USER);
  const cdi = { rates: async () => [] };
  const buy = (a: InvestmentAsset, date: string) => newInvestmentMovement({ asset_id: a.id, kind: 'contribution', amount_cents: 100, quantity: a.quote_symbol ? 1 : null, date }, USER);
  const snap = (assets: InvestmentAsset[], date = '2026-03-10') => ({ assets, movements: assets.map((a) => buy(a, date)), targets: null });

  it('um histórico por código (mesmo com dois ativos iguais) e o CDI desde o ano do primeiro aporte', () => {
    const r = marketRequests(snap([stock('ITSA4'), stock('ITSA4'), manual]), fakeClient().client, cdi, '2026-12-04');
    expect(r.map((x) => x.key)).toEqual(['history:brapi:ITSA4', 'cdi:2026-01-01']);
  });

  it('carteira vazia não pede nada; carteira antiga respeita o limite de 10 anos do Banco Central', () => {
    expect(marketRequests(snap([]), fakeClient().client, cdi, '2026-12-04')).toEqual([]);
    expect(marketRequests(snap([manual], '2010-05-01'), fakeClient().client, cdi, '2026-12-04').map((x) => x.key)).toEqual(['cdi:2017-01-01']);
  });

  it('monta o livro de preços com o que já está guardado', () => {
    const a = stock('ITSA4');
    const points: PricePoint[] = [{ date: '2026-11-27', closeE8: 1 }];
    const book = priceBookOf([a, stock('PETR4'), manual], (key) => (key === 'history:brapi:ITSA4' ? points : undefined));
    expect([...book]).toEqual([[a.id, points]]);
  });
});
