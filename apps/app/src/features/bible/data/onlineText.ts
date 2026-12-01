// Capítulos exibidos pelo leitor nativo. Não empacota textos integrais nem abre páginas externas.
// BKJ: REST público da edição Fiel 1611. NVI: serviço público ABíbliaDigital (terceiro).
import { BIBLE_BOOKS, getBook, normalizeText, type BibleTextSource, type IndexedVerse, type SearchScope, type Translation } from '@glife/domain/bible';

const BKJ_API = 'https://bkjfiel.com.br/wp-json/wp/v2/versiculos';
const NVI_API = 'https://abibliadigital.api.br/api';
const TIMEOUT_MS = 12000;
const MAX_VERSE = 176;
const CACHE_CHAPTERS = 8;

export const ONLINE_TRANSLATIONS: readonly Translation[] = [
  { id: 'online-bkj', abbr: 'BKJ', name: 'Bíblia King James Fiel 1611', source: 'online', credit: 'Bíblia King James Fiel 1611 · © BV Books · Texto: bkjfiel.com.br' },
  { id: 'online-nvi', abbr: 'NVI', name: 'Nova Versão Internacional', source: 'online', credit: 'Nova Versão Internacional® · © Biblica, Inc. · Texto: ABíbliaDigital' },
];

const BOOKS = BIBLE_BOOKS.map((b) => ({
  ...b,
  nvi: b.code === 'JOB' ? 'job' : normalizeText(b.abbr),
  bkj: b.code === 'ACT' ? 'atos-dos-apostolos' : b.code === 'SNG' ? 'cantares-de-salomao' : normalizeText(b.name).replace(/\s+/g, '-'),
}));
const BY_CODE = new Map(BOOKS.map((b) => [b.code, b]));
const BY_NVI = new Map(BOOKS.map((b) => [b.nvi, b]));
const BY_BKJ = new Map(BOOKS.map((b) => [b.bkj, b]));
const invalid = () => new Error('A fonte da tradução respondeu com texto ou referência inválida. Tente novamente.');
const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  return value as Record<string, unknown>;
};
const positive = (value: unknown, max: number): number => {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > max) throw invalid();
  return n;
};
const rows = (value: unknown): unknown[] => {
  if (!Array.isArray(value)) throw invalid();
  return value;
};

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…',
  aacute: 'á', agrave: 'à', acirc: 'â', atilde: 'ã', eacute: 'é', ecirc: 'ê', iacute: 'í', oacute: 'ó', ocirc: 'ô', otilde: 'õ', uacute: 'ú', uuml: 'ü', ccedil: 'ç',
  Aacute: 'Á', Agrave: 'À', Acirc: 'Â', Atilde: 'Ã', Eacute: 'É', Ecirc: 'Ê', Iacute: 'Í', Oacute: 'Ó', Ocirc: 'Ô', Otilde: 'Õ', Uacute: 'Ú', Uuml: 'Ü', Ccedil: 'Ç',
};

/** Renderizar como Text: retirar marcação, sem executar HTML e sem deslocar os versículos. */
function plainText(value: unknown): string {
  if (typeof value !== 'string' || value.length > 20000) throw invalid();
  return value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(?:br\b[^>]*|\/p|\/div)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, entity: string) => {
      if (!entity.startsWith('#')) return ENTITIES[entity] ?? whole;
      const n = /^#x/i.test(entity) ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : whole;
    })
    .replace(/\s+/g, ' ').trim();
}

function indexed(book: string, chapter: number, verse: number, text: string): IndexedVerse {
  const b = getBook(book);
  if (!b || chapter > b.chapters || !text) throw invalid();
  return { ref: `${book}.${chapter}.${verse}`, book, chapter, verse, text, norm: normalizeText(text) };
}

function bkjVerse(value: unknown): IndexedVerse {
  const row = record(value);
  const match = typeof row.slug === 'string' ? /^(.*)-(\d+)-(\d+)$/.exec(row.slug) : null;
  const book = match ? BY_BKJ.get(match[1]!) : undefined;
  if (!match || !book) throw invalid();
  const chapter = positive(match[2], book.chapters);
  const verse = positive(row.verse_number, MAX_VERSE);
  if (verse !== Number(match[3])) throw invalid();
  const content = record(row.content);
  if (content.protected === true) throw invalid();
  return indexed(book.code, chapter, verse, plainText(content.rendered));
}

export function createOnlineText(fetcher: typeof fetch = fetch): BibleTextSource {
  const cache = new Map<string, Promise<string[]>>();
  const request = async (url: string, init?: RequestInit) => {
    if (init?.signal?.aborted) throw new Error('Consulta cancelada.');
    const controller = new AbortController();
    const abort = () => controller.abort();
    init?.signal?.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetcher(url, { ...init, signal: controller.signal });
      if (!response.ok) throw new Error(`A fonte da tradução não respondeu agora (HTTP ${response.status}). Tente novamente.`);
      const data: unknown = await response.json();
      return { data, headers: response.headers };
    } finally {
      clearTimeout(timer);
      init?.signal?.removeEventListener('abort', abort);
    }
  };

  const bkjRows = async (params: Record<string, string>, maxPages: number, options: { scope?: SearchScope; signal?: AbortSignal; limit?: number } = {}) => {
    const out: IndexedVerse[] = [];
    let pages = 1;
    let total: number | null = null;
    for (let page = 1; page <= pages && out.length < (options.limit ?? Infinity); page++) {
      const query = new URLSearchParams({ per_page: '100', _fields: 'slug,verse_number,content', orderby: 'slug', order: 'asc', ...params, page: String(page) });
      const response = await request(`${BKJ_API}?${query}`, { signal: options.signal });
      const declared = response.headers.get('X-WP-TotalPages');
      if (declared !== null) pages = declared === '0' ? 0 : Math.min(positive(declared, 400), maxPages);
      const count = response.headers.get('X-WP-Total');
      if (count !== null) total = Number(count);
      out.push(...rows(response.data).map(bkjVerse).filter((v) => !options.scope || options.scope === 'all' || getBook(v.book)?.testament === options.scope));
    }
    return { verses: out, total };
  };

  const chapter = async (id: string, code: string, number: number): Promise<string[]> => {
    const book = BY_CODE.get(code)!;
    if (id === 'online-bkj') {
      // Slugs exatos: pede somente os versículos do capítulo; Salmos 119 ocupa duas páginas.
      const slug = Array.from({ length: MAX_VERSE }, (_, i) => `${book.bkj}-${number}-${i + 1}`).join(',');
      const { verses, total } = await bkjRows({ slug }, 2);
      if (!verses.length || (total !== null && total !== verses.length)) throw invalid();
      const result = new Array<string>(verses.length).fill('');
      for (const v of verses) {
        if (v.book !== code || v.chapter !== number || v.verse > result.length || result[v.verse - 1]) throw invalid();
        result[v.verse - 1] = v.text;
      }
      if (result.some((v) => !v)) throw invalid();
      return result;
    }
    const response = record((await request(`${NVI_API}/verses/nvi/${book.nvi}/${number}`)).data);
    const fromBook = record(response.book);
    const fromChapter = record(response.chapter);
    if (record(fromBook.abbrev).pt !== book.nvi || (fromBook.version !== undefined && fromBook.version !== 'nvi') || fromChapter.number !== number) throw invalid();
    const count = positive(fromChapter.verses, MAX_VERSE);
    const values = rows(response.verses);
    // O serviço informa quantidade de registros, não o maior número de versículo.
    // Uma omissão legítima não pode compactar os índices das marcações.
    if (values.length !== count) throw invalid();
    const result: string[] = [];
    const seen = new Set<number>();
    for (const value of values) {
      const row = record(value);
      const verse = positive(row.number, MAX_VERSE);
      if (seen.has(verse)) throw invalid();
      seen.add(verse);
      result[verse - 1] = plainText(row.text);
    }
    if (!result.some(Boolean)) throw invalid();
    return Array.from({ length: result.length }, (_, i) => result[i] ?? '');
  };

  return {
    async translations() {
      return ONLINE_TRANSLATIONS.map((t) => ({ ...t }));
    },
    async chapter(id, book, number) {
      const b = BY_CODE.get(book);
      if (!ONLINE_TRANSLATIONS.some((t) => t.id === id) || !b || !Number.isInteger(number) || number < 1 || number > b.chapters) return null;
      const key = `${id}/${book}/${number}`;
      let pending = cache.get(key);
      if (!pending) {
        pending = chapter(id, book, number);
        cache.set(key, pending);
        const own = pending;
        void pending.catch(() => { if (cache.get(key) === own) cache.delete(key); });
        if (cache.size > CACHE_CHAPTERS) cache.delete(cache.keys().next().value!);
      }
      return [...await pending];
    },
    async search(id, query, options) {
      if (!ONLINE_TRANSLATIONS.some((t) => t.id === id)) return null;
      // Não transmitir curingas SQL: o serviço NVI usa LIKE e "%" retornaria todo o texto.
      const term = (query.normalize('NFC').slice(0, 120).match(/[\p{L}\p{N}]{2,}/gu) ?? []).join(' ');
      if (!term) return [];
      if (id === 'online-bkj') {
        return (await bkjRows({ search: term, 'search_columns[]': 'post_content' }, 400, { ...options, limit: 200 })).verses.slice(0, 200);
      }
      const response = record((await request(`${NVI_API}/verses/search`, { method: 'POST', signal: options?.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 'nvi', search: term }) })).data);
      if (response.version !== undefined && response.version !== 'nvi') throw invalid();
      return rows(response.verses).map((value) => {
        const row = record(value);
        const book = BY_NVI.get(String(record(record(row.book).abbrev).pt));
        if (!book) throw invalid();
        return indexed(book.code, positive(row.chapter, book.chapters), positive(row.number, MAX_VERSE), plainText(row.text));
      });
    },
  };
}
