// Cache dos dados de mercado (histórico, CDI, ranking) guardado no aparelho: a tela mostra na hora o que já tem e a
// atualização acontece por trás. Puro (sem React); a tela assina `subscribe` e lê `snapshot`.
import type { LocalDb } from '@glife/domain/core';

export interface MarketCacheStore {
  readAll(): Promise<{ key: string; payload: string; fetchedAt: number }[]>;
  write(key: string, payload: string, fetchedAt: number): Promise<void>;
}

export interface MarketRequest<T = unknown> {
  key: string;
  /** por quanto tempo o dado guardado dispensa novo pedido */
  ttlMs: number;
  fetch: () => Promise<T>;
}

/** Retrato imutável: só troca de referência quando algo mudou (é o que o React compara). */
export interface MarketSnapshot {
  values: ReadonlyMap<string, unknown>;
  /** itens cuja última tentativa falhou */
  failed: ReadonlySet<string>;
}

export interface MarketCache {
  /** Lê o que está guardado no aparelho (uma vez). */
  hydrate(): Promise<void>;
  peek<T>(key: string): T | undefined;
  /** A última tentativa deste item falhou. */
  failed(key: string): boolean;
  /** Busca só o que venceu e avisa a tela uma vez no fim. Nunca lança: em falha, vale o dado antigo. */
  refresh(requests: readonly MarketRequest[]): Promise<void>;
  subscribe(listener: () => void): () => void;
  snapshot(): MarketSnapshot;
  /** Saiu da conta: respostas atrasadas não são mais guardadas. */
  dispose(): void;
}

const isEmptyList = (v: unknown) => Array.isArray(v) && v.length === 0;

export function createMarketCache(store: MarketCacheStore, now: () => number = Date.now): MarketCache {
  const entries = new Map<string, { value: unknown; at: number }>();
  const failures = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();
  const listeners = new Set<() => void>();
  let current: MarketSnapshot = { values: new Map(), failed: new Set() };
  let disposed = false;
  let hydrated: Promise<void> | null = null;

  const emit = () => {
    current = { values: new Map([...entries].map(([k, e]) => [k, e.value])), failed: new Set(failures) };
    for (const l of [...listeners]) l();
  };

  async function readStore() {
    try {
      for (const r of await store.readAll()) {
        if (entries.has(r.key)) continue;
        try {
          entries.set(r.key, { value: JSON.parse(r.payload), at: r.fetchedAt });
        } catch {
          // linha estragada: será buscada de novo
        }
      }
      if (entries.size) emit();
    } catch (e) {
      console.warn('Falha ao ler os dados de mercado guardados', e);
    }
  }

  async function load(r: MarketRequest) {
    try {
      const value = await r.fetch();
      if (disposed) return;
      failures.delete(r.key);
      const old = entries.get(r.key);
      // Lista vazia costuma ser a fonte fora do ar: não apaga a que já existia.
      if (old && isEmptyList(value) && !isEmptyList(old.value)) return;
      const at = now();
      entries.set(r.key, { value, at });
      await store.write(r.key, JSON.stringify(value), at).catch((e) => console.warn('Falha ao guardar os dados de mercado', e));
    } catch (e) {
      failures.add(r.key);
      console.warn('Falha ao buscar os dados de mercado', e);
    }
  }

  const cache: MarketCache = {
    hydrate() {
      disposed = false;
      return (hydrated ??= readStore());
    },
    peek: <T>(key: string) => entries.get(key)?.value as T | undefined,
    failed: (key) => failures.has(key),
    async refresh(requests) {
      await cache.hydrate();
      const started: Promise<void>[] = [];
      const joined: Promise<void>[] = [];
      for (const r of requests) {
        const running = inFlight.get(r.key);
        if (running) {
          joined.push(running);
          continue;
        }
        const have = entries.get(r.key);
        if (have && now() - have.at <= r.ttlMs) continue;
        const job = load(r).finally(() => inFlight.delete(r.key));
        inFlight.set(r.key, job);
        started.push(job);
      }
      if (started.length) {
        await Promise.all(started);
        if (!disposed) emit();
      }
      await Promise.all(joined);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => current,
    dispose() {
      disposed = true;
    },
  };
  return cache;
}

/** No banco local, em tabela que não sincroniza e é apagada ao sair da conta. */
export function createLocalMarketStore(db: LocalDb): MarketCacheStore {
  return {
    readAll: async () =>
      (await db.getAll<{ id: string; payload: string; fetched_at: number }>('SELECT id, payload, fetched_at FROM market_cache')).map((r) => ({
        key: r.id,
        payload: r.payload,
        fetchedAt: r.fetched_at,
      })),
    write: (key, payload, fetchedAt) =>
      db.writeTransaction(async (tx) => {
        await tx.execute('DELETE FROM market_cache WHERE id = ?', [key]);
        await tx.execute('INSERT INTO market_cache (id, payload, fetched_at) VALUES (?, ?, ?)', [key, payload, fetchedAt]);
      }),
  };
}
