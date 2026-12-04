// Histórico, ranking e busca do mercado pela função `quotes`. Puro (sem React): os hooks só embrulham.
// O cache (`marketCache`) guarda as respostas; na busca, falha de rede vira estado (`offline`) e nunca lança.
import { quoteSourceOf, type InvestmentAsset, type InvestmentsSnapshot, type PriceBook } from '@glife/domain/finance';
import { QUOTE_TTL_MS, SEARCH_MIN, keyOf, type MarketItem, type MarketSort, type MarketType, type PricePoint, type QuoteKey, type QuoteSource } from '@glife/domain/quotes';

import type { CdiClient } from './cdiClient';
import type { MarketRequest } from './marketCache';

export interface MarketClient {
  history(key: QuoteKey): Promise<PricePoint[]>;
  market(source: QuoteSource, sort: MarketSort, type?: MarketType): Promise<MarketItem[]>;
  search(query: string, types?: readonly MarketType[]): Promise<MarketItem[]>;
}

export type LoadStatus = 'idle' | 'loading' | 'ok' | 'empty' | 'offline';

const HISTORY_TTL_MS = 6 * 60 * 60 * 1000;
/** O Banco Central aceita no máximo 10 anos por consulta. */
const CDI_YEARS = 9;

const historyKey = (a: InvestmentAsset): { cacheKey: string; quote: QuoteKey } | null => {
  const source = quoteSourceOf(a.kind);
  if (!source || !a.quote_symbol) return null;
  const quote = { source, symbol: a.quote_symbol };
  return { cacheKey: `history:${keyOf(quote)}`, quote };
};

/** O CDI começa em 1º de janeiro do primeiro aporte (a chave não muda a cada dia); null sem movimentos. */
export function cdiStart(snapshot: InvestmentsSnapshot, today: string): string | null {
  const first = snapshot.movements[0]?.date;
  return first ? `${Math.max(Number(first.slice(0, 4)), Number(today.slice(0, 4)) - CDI_YEARS)}-01-01` : null;
}
export const cdiKey = (start: string) => `cdi:${start}`;

/** Tudo que as telas de Investimentos mostram do mercado: histórico de cada código e o CDI. */
export function marketRequests(snapshot: InvestmentsSnapshot, client: Pick<MarketClient, 'history'>, cdi: CdiClient, today: string): MarketRequest[] {
  const out = new Map<string, MarketRequest>();
  for (const a of snapshot.assets) {
    const k = historyKey(a);
    if (k) out.set(k.cacheKey, { key: k.cacheKey, ttlMs: HISTORY_TTL_MS, fetch: () => client.history(k.quote) });
  }
  const start = cdiStart(snapshot, today);
  if (start) out.set(cdiKey(start), { key: cdiKey(start), ttlMs: HISTORY_TTL_MS, fetch: () => cdi.rates(start, today) });
  return [...out.values()];
}

/** Histórico guardado de cada ativo automático. */
export function priceBookOf(assets: readonly InvestmentAsset[], peek: (key: string) => readonly PricePoint[] | undefined): PriceBook {
  const book = new Map<string, readonly PricePoint[]>();
  for (const a of assets) {
    const k = historyKey(a);
    const points = k && peek(k.cacheKey);
    if (points) book.set(a.id, points);
  }
  return book;
}

export function rankRequest(client: Pick<MarketClient, 'market'>, source: QuoteSource, sort: MarketSort, type?: MarketType): MarketRequest<MarketItem[]> {
  return { key: `rank:${source}:${sort}:${type ?? ''}`, ttlMs: QUOTE_TTL_MS, fetch: () => client.market(source, sort, type) };
}

export const SEARCH_DELAY_MS = 250;

/** Busca enquanto digita: espera 250 ms parado, precisa de 2 letras e descarta respostas de buscas antigas. */
export function createSearchController(o: { client: MarketClient; onResult: (r: { status: LoadStatus; items: MarketItem[]; query: string }) => void; delayMs?: number; types?: readonly MarketType[] }) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let seq = 0;
  return {
    set(query: string) {
      const q = query.trim();
      const mine = ++seq;
      if (timer) clearTimeout(timer);
      if (q.length < SEARCH_MIN) {
        o.onResult({ status: 'idle', items: [], query: q });
        return;
      }
      o.onResult({ status: 'loading', items: [], query: q });
      timer = setTimeout(async () => {
        try {
          const items = await o.client.search(q, o.types);
          if (mine === seq) o.onResult({ status: items.length ? 'ok' : 'empty', items, query: q });
        } catch {
          if (mine === seq) o.onResult({ status: 'offline', items: [], query: q });
        }
      }, o.delayMs ?? SEARCH_DELAY_MS);
    },
    dispose() {
      seq++;
      if (timer) clearTimeout(timer);
    },
  };
}
