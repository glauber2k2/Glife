// Cliente mínimo da API da Pluggy para as funções do Open Finance. A chave (apiKey, 2 h) fica em memória por 100 min.
// Erros preservam só etapa fixa e status: corpo, URL e credenciais nunca vão para resposta nem log.
import { pluggyPage } from '@glife/domain/openfinance';

const BASE = 'https://api.pluggy.ai';
const KEY_TTL_MS = 100 * 60 * 1000;
const MAX_PAGES = 20;

export class PluggyError extends Error {
  constructor(readonly status: number, readonly operation: 'auth' | 'accounts' | 'transactions' | 'item' | 'unknown' = 'unknown') {
    super(`Pluggy respondeu ${status}`);
  }
}

export type TransactionsFrom = { dateFrom: string } | { createdAtFrom: string };

export interface PluggyClient {
  accounts(itemId: string): Promise<unknown[]>;
  transactions(accountId: string, from: TransactionsFrom): Promise<unknown[]>;
  item(itemId: string): Promise<{ consentExpiresAt: string | null; status: string | null }>;
}

type Fetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export function createPluggyClient(deps: { clientId: string; clientSecret: string; fetch?: Fetch; now?: () => number }): PluggyClient {
  const doFetch: Fetch = deps.fetch ?? ((i, init) => fetch(i, init));
  const now = deps.now ?? (() => Date.now());
  let key: { value: string; until: number } | null = null;

  async function apiKey(force = false): Promise<string> {
    if (!force && key && key.until > now()) return key.value;
    const res = await doFetch(`${BASE}/auth`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: deps.clientId, clientSecret: deps.clientSecret }),
    });
    if (!res.ok) throw new PluggyError(res.status, 'auth');
    const body = (await res.json().catch(() => null)) as { apiKey?: unknown } | null;
    if (typeof body?.apiKey !== 'string' || !body.apiKey) throw new PluggyError(502, 'auth');
    key = { value: body.apiKey, until: now() + KEY_TTL_MS };
    return key.value;
  }

  async function get(path: string, operation: 'accounts' | 'transactions' | 'item'): Promise<unknown> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await doFetch(`${BASE}${path}`, { headers: { 'X-API-KEY': await apiKey(attempt > 0) } });
      if (res.status === 401 && attempt === 0) continue;
      if (!res.ok) throw new PluggyError(res.status, operation);
      return res.json().catch(() => null);
    }
    throw new PluggyError(401, operation);
  }

  return {
    async accounts(itemId) {
      return pluggyPage(await get(`/accounts?itemId=${encodeURIComponent(itemId)}`, 'accounts')).results;
    },
    async transactions(accountId, from) {
      // A API v2 fixa até 500 registros por página e recusa o parâmetro pageSize.
      const q = new URLSearchParams({ accountId });
      if ('dateFrom' in from) q.set('dateFrom', from.dateFrom);
      else q.set('createdAtFrom', from.createdAtFrom);
      const all: unknown[] = [];
      let path: string | null = `/v2/transactions?${q}`;
      for (let page = 0; path && page < MAX_PAGES; page++) {
        const { results, next } = pluggyPage(await get(path, 'transactions'));
        all.push(...results);
        // `next` vem como query string ("?accountId=…&after=…"); qualquer outra coisa (URL de outro host) é recusada.
        path = next && next.startsWith('?') ? `/v2/transactions${next}` : null;
      }
      return all;
    },
    async item(itemId) {
      const body = (await get(`/items/${encodeURIComponent(itemId)}`, 'item')) as { consentExpiresAt?: unknown; status?: unknown } | null;
      return {
        consentExpiresAt: typeof body?.consentExpiresAt === 'string' ? body.consentExpiresAt : null,
        status: typeof body?.status === 'string' ? body.status : null,
      };
    },
  };
}
