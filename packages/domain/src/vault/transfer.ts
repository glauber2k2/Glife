// Trazer e levar senhas: CSV dos outros gerenciadores e o que entra no cofre. Só em memória; nada é gravado aqui.
// O que não couber ou não der para ler é contado, nunca cortado em silêncio.
import type { Listed } from './list.ts';
import { siteName } from './hints.ts';
import { blankContent, cleanSite, itemContentSchema, type ItemContent } from './model.ts';

export type ImportProblem = 'unknown' | 'password' | 'damaged' | 'encoding' | 'empty' | 'too_many';
/** Não leva conteúdo do arquivo. */
export class ImportError extends Error {
  readonly problem: ImportProblem;
  constructor(problem: ImportProblem) {
    super(problem);
    this.name = 'ImportError';
    this.problem = problem;
  }
}

export interface Found {
  items: ItemContent[];
  /** cartões, endereços e chaves de acesso: o cofre não guarda */
  left: number;
  noPassword: number;
  /** linha ilegível ou maior do que cabe */
  broken: number;
}

export const IMPORT_MAX = 5000;

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** O que o arquivo é, pelo conteúdo. */
export function fileKind(text: string): 'spass' | 'csv' | 'backup' | null {
  const head = text.replace(/^\uFEFF/, '').trimStart();
  if (head.startsWith('{')) return head.slice(0, 200).includes('"glifecofre"') ? 'backup' : null;
  if (head.length > 60 && /^[A-Za-z0-9+/=\s]+$/.test(head)) return 'spass';
  return /[,;\t]/.test(head.split(/\r?\n/, 1)[0]!) ? 'csv' : null;
}

const COLUMNS = {
  name: ['name', 'title', 'nome', 'titulo', 'account'],
  app: ['app_name'],
  url: ['url', 'login_uri', 'website', 'web_site', 'site', 'uri', 'origin_url', 'endereco'],
  package: ['package_name'],
  username: ['username', 'login_username', 'username_value', 'login_name', 'user_name', 'user', 'email', 'login', 'usuario'],
  password: ['password', 'login_password', 'password_value', 'senha'],
  note: ['note', 'notes', 'comments', 'extra', 'credential_memo', 'nota', 'notas', 'anotacao'],
  fields: ['fields'],
  code: ['otp', 'totp', 'login_totp', 'otpauth'],
  favorite: ['favorite', 'fav', 'favorita'],
  type: ['type'],
  changed: ['modified_time', 'timepasswordchanged'],
} as const;
type Column = keyof typeof COLUMNS;

/** Nome único de cada coluna conhecida; as outras ficam de fora. */
const columnsOf = (header: readonly string[]): (Column | null)[] => {
  const names = header.map((h) => fold(h).replace(/\s+/g, '_'));
  const chosen = new Map<number, Column>();
  for (const [column, known] of Object.entries(COLUMNS) as [Column, readonly string[]][]) {
    const at = known.map((k) => names.indexOf(k)).find((i) => i >= 0);
    if (at !== undefined) chosen.set(at, column);
  }
  return names.map((_, i) => chosen.get(i) ?? null);
};

const APP = /^android(?:app)?:\/\/(?:.*@)?([^/@]+)/i;
const looksLikeAddress = (name: string) => /^[a-z]+:\/\/|^[^\s.]+(\.[^\s.]+)+$/i.test(name);

/** Segundos ou milissegundos; fora do razoável, não vale. */
function dateOf(text: string, now: Date): string | null {
  const n = Number(text);
  const ms = n > 1e11 ? n : n * 1000;
  return ms > Date.UTC(2005, 0) && ms <= now.getTime() ? new Date(ms).toISOString() : null;
}

/** Uma conta ou nota. null: a linha não tem o que guardar. */
function contentOf(row: Partial<Record<Column, string>>, now: Date): ItemContent | null {
  const get = (c: Column) => row[c] ?? '';
  const sites: string[] = [];
  const apps = get('package') ? [get('package')] : [];
  // O Bitwarden põe vários endereços na mesma célula.
  for (const address of get('url').split(/,(?=\s*[a-z]+:\/\/)/i)) {
    const app = APP.exec(address.trim())?.[1];
    // O LastPass marca nota segura com este endereço.
    const site = app || address.trim() === 'http://sn' ? null : cleanSite(address);
    if (app && !apps.includes(app)) apps.push(app);
    if (site && !sites.includes(site)) sites.push(site);
  }
  const notes = [get('note').trim(), get('fields').trim(), get('code') && `Chave do código de verificação: ${get('code')}`].filter(Boolean).join('\n');
  const password = get('password');
  const username = get('username').trim();
  if (!password && !notes) return null;
  const note = /note/i.test(get('type')) || (!password && !username && !sites.length && !apps.length);
  const written = get('name').trim();
  const name = (written && looksLikeAddress(written) ? siteName(written) || written : written) || get('app').trim() || siteName(sites[0] ?? '') || username;
  return {
    ...blankContent(note ? 'note' : 'login', dateOf(get('changed'), now) ?? now.toISOString()),
    name: name.slice(0, 200),
    username,
    password,
    sites,
    apps,
    notes,
    favorite: /^(1|true)$/i.test(get('favorite').trim()),
  };
}

/** O preenchimento guarda o app como pacote#assinatura; fora dele vale só o pacote. */
export const appPackage = (app: string) => app.split('#', 1)[0]!;
const shares = (a: ItemContent, b: ItemContent) => a.sites.some((s) => b.sites.includes(s)) || a.apps.some((x) => b.apps.some((y) => appPackage(x) === appPackage(y)));
const placed = (c: ItemContent) => c.sites.length + c.apps.length > 0;
const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

/** As linhas de uma tabela, já em itens. A mesma conta em vários endereços vira um item só. */
export function collect(header: readonly string[], lines: readonly (readonly string[] | null)[], now: Date): Found {
  const columns = columnsOf(header);
  if (!columns.includes('password')) throw new ImportError('unknown');
  if (lines.length > IMPORT_MAX) throw new ImportError('too_many');
  const found: Found = { items: [], left: 0, noPassword: 0, broken: 0 };
  const known = new Map<string, ItemContent[]>();
  for (const line of lines) {
    if (!line || line.length !== header.length) {
      found.broken++;
      continue;
    }
    const row: Partial<Record<Column, string>> = {};
    columns.forEach((c, i) => c && (row[c] = line[i]!));
    if (row.type && !/^(login|password|note|securenote)$/i.test(row.type.trim())) {
      found.left++;
      continue;
    }
    const content = contentOf(row, now);
    if (!content) {
      found.noPassword++;
      continue;
    }
    if (!itemContentSchema.safeParse(content).success) {
      found.broken++;
      continue;
    }
    const key = JSON.stringify([content.kind, content.username, content.password, content.notes]);
    const twins = known.get(key) ?? [];
    const twin = twins.find((t) => t.name === content.name || shares(t, content));
    const both = twin && { ...twin, sites: union(twin.sites, content.sites), apps: union(twin.apps, content.apps) };
    if (twin && both && itemContentSchema.safeParse(both).success) Object.assign(twin, both);
    else {
      found.items.push(content);
      known.set(key, [...twins, content]);
    }
  }
  return found;
}

/** Linhas do CSV. Aspas protegem separador, quebra e aspas dobradas. */
function parseCsv(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    cell = '';
    if (row.length > 1 || row[0] !== '') rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += c;
        i++;
      } else quoted = false;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === separator) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endRow();
    } else cell += c;
  }
  if (quoted) throw new ImportError('damaged');
  endRow();
  return rows;
}

export function readCsv(file: string, now: Date): Found {
  const text = file.replace(/^\uFEFF/, '');
  // Letra que não deu para ler: a senha entraria errada.
  if (text.includes('\uFFFD')) throw new ImportError('encoding');
  const first = text.split(/\r?\n/, 1)[0]!;
  const separator = [',', ';', '\t'].map((s) => [s, first.split(s).length] as const).sort((a, b) => b[1] - a[1])[0]![0];
  const [header, ...lines] = parseCsv(text, separator);
  if (!header) throw new ImportError('empty');
  const found = collect(header, lines, now);
  if (!lines.length) throw new ImportError('empty');
  return found;
}

export interface ImportRow {
  content: ItemContent;
  /** different: a conta já está no cofre com outra senha ou anotação */
  state: 'new' | 'different' | 'same';
}

/** Compara com o cofre aberto (sem a lixeira). Nada do cofre muda: a diferente entra como outro item. */
export function importPlan(items: readonly ItemContent[], here: readonly Listed[]): ImportRow[] {
  const mine = here.flatMap((h) => (h.content ? [h.content] : []));
  return items.map((content) => {
    const close = mine.filter(
      (m) => m.kind === content.kind && fold(m.username) === fold(content.username) && (placed(m) && placed(content) ? shares(m, content) : fold(m.name) === fold(content.name)),
    );
    const same = close.some((m) => m.password === content.password && (!content.notes || m.notes === content.notes));
    return { content, state: same ? 'same' : close.length ? 'different' : 'new' };
  });
}

const cell = (text: string) => (/[",\r\n]|^\s|\s$/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** O formato do Google, que os outros gerenciadores também leem: uma linha por endereço. */
export function toCsv(items: readonly ItemContent[]): string {
  const lines = items.flatMap((c) => {
    const addresses = [...c.sites.map((s) => `https://${s}/`), ...c.apps.map((a) => `android://${appPackage(a)}/`)];
    return (addresses.length ? addresses : ['']).map((url) => [c.name, url, c.username, c.password, c.notes].map(cell).join(','));
  });
  return ['name,url,username,password,note', ...lines, ''].join('\r\n');
}
