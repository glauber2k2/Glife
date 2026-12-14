// Regras puras da busca de ativo com sugestões: destaque do trecho (sem acento e sem caixa), setas do teclado,
// tipo de mercado de cada tipo de ativo e o total de um aporte pelo preço de hoje.
import { quoteSourceOf, unitsValue, type AssetKind } from '@glife/domain/finance';
import { SYMBOL_PATTERNS, type MarketItem, type MarketType, type QuoteSource } from '@glife/domain/quotes';

const fold = (ch: string) =>
  ch
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/** Pedaços do texto com o trecho que casou com `query` marcado (`hit`). */
export function highlightParts(text: string, query: string): { text: string; hit: boolean }[] {
  const chars = [...text];
  const folded = chars.map(fold);
  const q = fold(query.trim());
  if (!q) return [{ text, hit: false }];
  // Posição do casamento no texto dobrado, convertida de volta para índices de caractere.
  const joined = folded.join('');
  const at = joined.indexOf(q);
  if (at < 0) return [{ text, hit: false }];
  let pos = 0;
  let start = -1;
  let end = -1;
  for (let i = 0; i < folded.length; i++) {
    if (start < 0 && pos >= at) start = i;
    pos += folded[i]!.length;
    if (start >= 0 && pos >= at + q.length) {
      end = i + 1;
      break;
    }
  }
  const parts = [
    { text: chars.slice(0, start).join(''), hit: false },
    { text: chars.slice(start, end).join(''), hit: true },
    { text: chars.slice(end).join(''), hit: false },
  ];
  return parts.filter((p) => p.text.length > 0);
}

/** Próxima opção ativa com as setas (dá a volta); -1 sem opções. */
export function moveActive(index: number, count: number, dir: 'up' | 'down'): number {
  if (count <= 0) return -1;
  if (index < 0) return dir === 'down' ? 0 : count - 1;
  return dir === 'down' ? (index + 1) % count : (index - 1 + count) % count;
}

/** Ação e FII buscam na B3 inteira (o tipo escolhido vem primeiro): o código exato não diz se é ação, FII ou ETF. */
export function typesForKind(kind: AssetKind): MarketType[] {
  return kind === 'stocks' ? ['stock', 'reit'] : kind === 'reits' ? ['reit', 'stock'] : kind === 'crypto' ? ['crypto'] : [];
}

/** Código B3 digitado à mão (ETF, BDR, sem internet): vale se o texto inteiro tiver o formato. Cripto escolhe na lista. */
export function typedSymbol(text: string, source: QuoteSource): string | null {
  if (source !== 'brapi') return null;
  const code = text.trim().toUpperCase();
  return SYMBOL_PATTERNS.brapi.test(code) ? code : null;
}

/** Ativo vivo que você já tem com este código na mesma fonte (aberto ou encerrado); null se não houver. */
export function ownedAsset<T extends { kind: AssetKind; quote_symbol: string | null; deleted_at: string | null }>(
  mine: readonly T[],
  source: QuoteSource,
  symbol: string,
): T | null {
  const code = symbol.trim().toUpperCase();
  if (!code) return null;
  return mine.find((a) => a.deleted_at === null && quoteSourceOf(a.kind) === source && a.quote_symbol?.trim().toUpperCase() === code) ?? null;
}

export function kindForMarketType(type: MarketType): AssetKind {
  return type === 'stock' ? 'stocks' : type === 'reit' ? 'reits' : 'crypto';
}

/** Centavos de `qty` (× 10⁸) ao preço `priceE8`; null sem um dos dois. */
export function totalAtPrice(qty: number | null, priceE8: number | null): number | null {
  if (qty === null || priceE8 === null || qty <= 0 || priceE8 <= 0) return null;
  return unitsValue(qty, priceE8);
}

export interface SuggestionGroup {
  title: string;
  items: MarketItem[];
}

const stub = (source: QuoteSource, symbol: string, ticker: string, name: string, type: MarketType): MarketItem => ({
  source, symbol, ticker, name, type, priceE8: null, changeDay: null, change30d: null, change1y: null, volume: null,
});
/** Mais buscados quando o campo ainda está vazio (sem preço: a cotação chega ao escolher ou salvar). */
const POPULAR_STOCKS = [stub('brapi', 'PETR4', 'PETR4', 'Petrobras PN', 'stock'), stub('brapi', 'ITUB4', 'ITUB4', 'Itaú Unibanco PN', 'stock'), stub('brapi', 'VALE3', 'VALE3', 'Vale ON', 'stock')];
const POPULAR_REITS = [stub('brapi', 'KNRI11', 'KNRI11', 'Kinea Renda Imobiliária', 'reit'), stub('brapi', 'MXRF11', 'MXRF11', 'Maxi Renda', 'reit'), stub('brapi', 'XPML11', 'XPML11', 'XP Malls', 'reit')];
const POPULAR_CRYPTO = [
  stub('coingecko', 'bitcoin', 'BTC', 'Bitcoin', 'crypto'),
  stub('coingecko', 'ethereum', 'ETH', 'Ethereum', 'crypto'),
  stub('coingecko', 'solana', 'SOL', 'Solana', 'crypto'),
  stub('coingecko', 'tether', 'USDT', 'Tether', 'crypto'),
];
/** Sigla das criptos mais comuns (o ativo guarda o nome usado na fonte: "bitcoin"). */
export const coinTicker = (symbol: string | null) => POPULAR_CRYPTO.find((c) => c.symbol === symbol)?.ticker ?? '';
const SUGGESTION_LIMIT = 4;

/**
 * Sugestões ao tocar na busca sem digitar (protótipo investimentos-v2): "Seus ativos" da mesma fonte e "Mais buscados"
 * sem repetir. `mine` = ativos vivos e abertos (quem chama filtra).
 */
export function initialSuggestions(kind: AssetKind, mine: readonly { name: string; kind: AssetKind; quote_symbol: string | null }[]): SuggestionGroup[] {
  const source = kind === 'crypto' ? 'coingecko' : kind === 'stocks' || kind === 'reits' ? 'brapi' : null;
  if (!source) return [];
  const own = mine
    .filter((a) => a.quote_symbol && (source === 'coingecko' ? a.kind === 'crypto' : a.kind === 'stocks' || a.kind === 'reits'))
    .slice(0, 5)
    .map((a) => stub(source, a.quote_symbol!, a.quote_symbol!.toUpperCase(), a.name, a.kind === 'crypto' ? 'crypto' : a.kind === 'reits' ? 'reit' : 'stock'));
  const popular = (source === 'coingecko' ? POPULAR_CRYPTO : kind === 'reits' ? [...POPULAR_REITS, ...POPULAR_STOCKS] : [...POPULAR_STOCKS, ...POPULAR_REITS])
    .filter((p) => !own.some((o) => o.symbol === p.symbol))
    .slice(0, SUGGESTION_LIMIT);
  return [...(own.length ? [{ title: 'Seus ativos', items: own }] : []), { title: 'Mais buscados', items: popular }];
}
