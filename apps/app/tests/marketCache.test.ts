import { describe, expect, it, vi } from 'vitest';

import { createLocalMarketStore, createMarketCache, type MarketCacheStore } from '../src/features/finance/data/marketCache';
import { financeLocalTables } from '../src/features/finance/data/schema';
import { createSqliteLocalDb } from './support/sqliteLocalDb';

const HOUR = 3_600_000;

/** Armazenamento que sobrevive a um "reinício" do app (nova instância do cache). */
function memoryStore(): MarketCacheStore & { rows: Map<string, { payload: string; fetchedAt: number }> } {
  const rows = new Map<string, { payload: string; fetchedAt: number }>();
  return {
    rows,
    readAll: async () => [...rows].map(([key, r]) => ({ key, ...r })),
    write: async (key, payload, fetchedAt) => void rows.set(key, { payload, fetchedAt }),
  };
}
function setup(store = memoryStore()) {
  const clock = { now: 1_000 };
  return { store, clock, cache: createMarketCache(store, () => clock.now) };
}
const req = <T,>(key: string, fetch: () => Promise<T>, ttlMs = HOUR) => ({ key, ttlMs, fetch });

describe('cache do mercado', () => {
  it('depois de reabrir o app, o dado guardado aparece sem nenhum pedido', async () => {
    const a = setup();
    await a.cache.refresh([req('x', async () => [1, 2])]);
    const b = setup(a.store);
    await b.cache.hydrate();
    expect(b.cache.peek('x')).toEqual([1, 2]);
  });

  it('dado novo não é pedido de novo; vencido é, e o antigo continua visível enquanto isso', async () => {
    const { cache, clock } = setup();
    const fetch = vi.fn(async () => 'v1');
    await cache.refresh([req('x', fetch)]);
    await cache.refresh([req('x', fetch)]);
    expect(fetch).toHaveBeenCalledTimes(1);

    clock.now += HOUR + 1;
    let finish!: (v: string) => void;
    const done = cache.refresh([req('x', () => new Promise<string>((r) => (finish = r)))]);
    await vi.waitFor(() => expect(finish).toBeDefined());
    expect(cache.peek('x')).toBe('v1');
    finish('v2');
    await done;
    expect(cache.peek('x')).toBe('v2');
  });

  it('dois pedidos iguais ao mesmo tempo viram um', async () => {
    const { cache } = setup();
    const fetch = vi.fn(async () => 1);
    await Promise.all([cache.refresh([req('x', fetch)]), cache.refresh([req('x', fetch)])]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('avisa a tela uma vez por lote, não uma por item', async () => {
    const { cache } = setup();
    const changed = vi.fn();
    cache.subscribe(changed);
    const before = cache.snapshot();
    expect(cache.snapshot()).toBe(before);
    await cache.refresh([req('x', async () => 1), req('y', async () => 2)]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(cache.snapshot()).not.toBe(before);
    expect(cache.snapshot().values.get('y')).toBe(2);
  });

  it('falha de rede não lança, mantém o antigo, marca a falha e tenta de novo na próxima', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { cache, clock } = setup();
    await cache.refresh([req('x', async () => 'bom')]);
    clock.now += HOUR + 1;
    await cache.refresh([req('x', () => Promise.reject(new Error('offline')))]);
    expect(cache.peek('x')).toBe('bom');
    expect(cache.failed('x')).toBe(true);
    await cache.refresh([req('x', async () => 'melhor')]);
    expect(cache.peek('x')).toBe('melhor');
    expect(cache.failed('x')).toBe(false);
    vi.restoreAllMocks();
  });

  it('lista vazia não apaga a que já existia', async () => {
    const { cache, clock } = setup();
    await cache.refresh([req('x', async () => [1])]);
    clock.now += HOUR + 1;
    await cache.refresh([req('x', async () => [])]);
    expect(cache.peek('x')).toEqual([1]);
  });

  it('linha estragada no aparelho é ignorada', async () => {
    const { store, cache } = setup();
    store.rows.set('x', { payload: '{quebrado', fetchedAt: 1 });
    store.rows.set('y', { payload: '[3]', fetchedAt: 1 });
    await cache.hydrate();
    expect(cache.peek('x')).toBeUndefined();
    expect(cache.peek('y')).toEqual([3]);
  });

  it('depois de sair da conta, resposta atrasada não é gravada no aparelho', async () => {
    const { store, cache } = setup();
    let finish!: (v: number) => void;
    const done = cache.refresh([req('x', () => new Promise<number>((r) => (finish = r)))]);
    await vi.waitFor(() => expect(finish).toBeDefined());
    cache.dispose();
    finish(1);
    await done;
    expect(store.rows.size).toBe(0);
  });
});

describe('cache do mercado no banco local', () => {
  it('grava, substitui e lê de volta', async () => {
    const store = createLocalMarketStore(await createSqliteLocalDb(financeLocalTables));
    await store.write('x', '[1]', 10);
    await store.write('x', '[2]', 20);
    expect(await store.readAll()).toEqual([{ key: 'x', payload: '[2]', fetchedAt: 20 }]);
  });
});
