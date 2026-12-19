// Ponte entre o markdown guardado das notas e o documento do editor de texto rico (JSON no formato do ProseMirror/
// TipTap). O markdown continua sendo a fonte (sync, busca, IA, MCP e exportação não mudam); o editor só converte ao
// abrir e ao gravar uma edição. Ida e volta sem edição devolvem o mesmo texto: o que o editor não sabe mostrar (`####`,
// `* item`, link antigo `[[Título]]`, cerca `~~~`) fica guardado nos atributos de origem (`prefix`, `raw`, `open`).
// As marcações são lidas pelas mesmas regras do preview (@glife/domain/links), sem escape: texto como `**` digitado
// à mão pode virar formatação ao reabrir, como já acontecia.
import { HIGHLIGHT_COLORS } from '../bible/index.ts';
import { inlinePieces, type PreviewPiece } from '../links/livePreview.ts';
import { nextCodeFence } from '../links/markdownCode.ts';

export interface RichMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface RichNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  text?: string;
  marks?: RichMark[];
}

const HEADING = /^(#{1,6})\s+/;
const QUOTE = /^>\s?/;
const BULLET = /^(\s*)[-*+]\s+/;
const LINK = /^\[\[([^[\]\n]+?)\]\]$/;
const TYPED = /^([a-z_]+):(.+)$/;
const COLORS = new Set<string>(HIGHLIGHT_COLORS);

/** Ordem das marcas no JSON (a do editor não importa: o ProseMirror reordena). */
const RANK = ['bold', 'italic', 'underline', 'strike', 'code', 'highlight'];

// ---------------------------------------------------------------- markdown → documento

function markOf(p: PreviewPiece): RichMark | null {
  switch (p.style) {
    case 'bold': case 'italic': case 'underline': case 'strike': case 'code': return { type: p.style };
    case 'highlight': return { type: 'highlight', attrs: { color: p.color ?? 'yellow' } };
    default: return null;
  }
}

function sameMarks(a: RichMark[] | undefined, b: RichMark[] | undefined): boolean {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

function linkAttrs(inner: string, raw: string | null): Record<string, unknown> {
  const pipe = inner.indexOf('|');
  const target = (pipe >= 0 ? inner.slice(0, pipe) : inner).trim();
  const label = pipe >= 0 ? inner.slice(pipe + 1).trim() : '';
  const typed = target.match(TYPED);
  return {
    type: typed ? typed[1]! : 'note_title',
    ref: typed ? typed[2]!.trim() : target,
    label: label || null,
    raw,
  };
}

/** Texto de um link (`[[tipo:ref]]` ou `[[tipo:ref|rótulo]]`) como nó do editor; outro texto dá null. */
export function wikilinkFromText(text: string): RichNode | null {
  const m = text.trim().match(LINK);
  if (!m || !m[1]!.trim()) return null;
  return { type: 'wikilink', attrs: linkAttrs(m[1]!, null) };
}

/** Conteúdo de uma linha: texto com marcas e links; as marcações somem. */
function inlineNodes(line: string): RichNode[] {
  const pieces = inlinePieces(line);
  const points = [...new Set([0, line.length, ...pieces.flatMap((p) => [p.from, p.to])])].sort((a, b) => a - b);
  const marksAt = (from: number, to: number) => {
    const marks: RichMark[] = [];
    for (const p of pieces) {
      if (p.kind !== 'style' || p.from > from || to > p.to) continue;
      const mark = markOf(p);
      if (mark && !marks.some((m) => m.type === mark.type)) marks.push(mark);
    }
    return marks.sort((a, b) => RANK.indexOf(a.type) - RANK.indexOf(b.type));
  };
  const out: RichNode[] = [];
  const push = (node: RichNode) => {
    const last = out[out.length - 1];
    if (node.type === 'text' && last?.type === 'text' && sameMarks(last.marks, node.marks)) last.text += node.text!;
    else out.push(node);
  };
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]!;
    const to = points[i + 1]!;
    if (pieces.some((p) => p.kind === 'hide' && p.from < p.to && p.from <= from && to <= p.to)) continue;
    const link = pieces.find((p) => p.kind === 'link' && p.from <= from && to <= p.to);
    const marks = marksAt(from, to);
    if (link) {
      if (link.from !== from) continue;
      const raw = line.slice(link.from, link.to);
      const node: RichNode = { type: 'wikilink', attrs: linkAttrs(raw.slice(2, -2), raw) };
      if (marks.length) node.marks = marks;
      out.push(node);
      continue;
    }
    const node: RichNode = { type: 'text', text: line.slice(from, to) };
    if (marks.length) node.marks = marks;
    push(node);
  }
  return out;
}

function withInline(type: string, line: string, attrs?: Record<string, unknown>): RichNode {
  const content = inlineNodes(line);
  const node: RichNode = { type };
  if (attrs) node.attrs = attrs;
  if (content.length) node.content = content;
  return node;
}

/** O markdown da nota como documento do editor (uma linha = um bloco). */
export function markdownToDoc(markdown: string): RichNode {
  return { type: 'doc', content: parseBlocks(markdown.split('\n')) };
}

/**
 * Itens de lista em sequência viram uma lista; o recuo põe o item dentro do anterior com recuo menor (lista dentro
 * do item, como o editor faz ao recuar: desfazer o recuo funciona igual ao reabrir).
 */
function parseList(items: { indent: number; prefix: string; text: string }[]): RichNode {
  const root: RichNode = { type: 'bulletList', content: [] };
  const stack: { indent: number; item: RichNode }[] = [];
  for (const { indent, prefix, text } of items) {
    while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop();
    const node: RichNode = { type: 'listItem', attrs: { prefix }, content: [withInline('paragraph', text)] };
    const parent = stack[stack.length - 1]?.item;
    if (!parent) root.content!.push(node);
    else {
      let sub = parent.content!.find((n) => n.type === 'bulletList');
      if (!sub) parent.content!.push((sub = { type: 'bulletList', content: [] }));
      sub.content!.push(node);
    }
    stack.push({ indent, item: node });
  }
  return root;
}

function parseBlocks(lines: string[]): RichNode[] {
  const blocks: RichNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const fence = nextCodeFence(line, '');
    if (fence) {
      const body: string[] = [];
      let close: string | null = null;
      for (i++; i < lines.length; i++) {
        if (nextCodeFence(lines[i]!, fence) === '') { close = lines[i]!; i++; break; }
        body.push(lines[i]!);
      }
      const info = line.trim().slice(fence.length).trim();
      const text = body.join('\n');
      const node: RichNode = { type: 'codeBlock', attrs: { language: info || null, open: line, close } };
      if (text) node.content = [{ type: 'text', text }];
      blocks.push(node);
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push(withInline('heading', line.slice(heading[0].length), { level: Math.min(heading[1]!.length, 3), prefix: heading[0] }));
      i++;
      continue;
    }
    if (QUOTE.test(line)) {
      // O que vem depois do `>` é lido como blocos (lista, título e código dentro da citação).
      const inner: string[] = [];
      for (let q: RegExpMatchArray | null; i < lines.length && (q = lines[i]!.match(QUOTE)); i++) inner.push(lines[i]!.slice(q[0].length));
      blocks.push({ type: 'blockquote', content: parseBlocks(inner) });
      continue;
    }
    if (BULLET.test(line)) {
      const items: { indent: number; prefix: string; text: string }[] = [];
      for (let b: RegExpMatchArray | null; i < lines.length && !nextCodeFence(lines[i]!, '') && (b = lines[i]!.match(BULLET)); i++) {
        items.push({ indent: b[1]!.length, prefix: b[0], text: lines[i]!.slice(b[0].length) });
      }
      blocks.push(parseList(items));
      continue;
    }
    blocks.push(withInline('paragraph', line));
    i++;
  }
  return blocks;
}

// ---------------------------------------------------------------- documento → markdown

interface Delim { key: string; open: string; close: string }
interface Token { body: string; text: boolean; marks: RichMark[] }

/** De fora para dentro. Negrito fica por fora do itálico (`**a *b* c**`; o contrário o leitor não entende). */
const NEST = ['highlight', 'underline', 'strike', 'bold', 'italic', 'code'];

function delim(mark: RichMark): Delim {
  switch (mark.type) {
    case 'highlight': {
      const raw = String(mark.attrs?.color ?? 'yellow');
      const color = COLORS.has(raw) ? raw : 'yellow';
      return { key: `highlight:${color}`, open: color === 'yellow' ? '==' : `=={${color}}`, close: '==' };
    }
    case 'bold': return { key: 'bold', open: '**', close: '**' };
    case 'italic': return { key: 'italic', open: '*', close: '*' };
    case 'underline': return { key: 'underline', open: '++', close: '++' };
    case 'strike': return { key: 'strike', open: '~~', close: '~~' };
    default: return { key: 'code', open: '`', close: '`' };
  }
}

/**
 * Marcas de um trecho como delimitadores, de fora para dentro. `grouped` junta negrito e itálico num delimitador só
 * (`**`, `*` ou `***`), trocado inteiro quando muda: fica mais longo, mas é o que o leitor sempre entende.
 */
function delimsOf(marks: RichMark[], grouped: boolean): Delim[] {
  const known = marks.filter((m) => NEST.includes(m.type)).sort((a, b) => NEST.indexOf(a.type) - NEST.indexOf(b.type));
  if (!grouped) return known.map(delim);
  const bold = known.some((m) => m.type === 'bold');
  const italic = known.some((m) => m.type === 'italic');
  const out: Delim[] = [];
  for (const m of known) {
    // O itálico entra no lugar do negrito (mesma posição na ordem: logo antes do código).
    if (m.type === 'bold' || (m.type === 'italic' && !bold)) out.push(emph(bold, italic));
    else if (m.type !== 'italic') out.push(delim(m));
  }
  return out;
}

function emph(bold: boolean, italic: boolean): Delim {
  const mark = bold && italic ? '***' : bold ? '**' : '*';
  return { key: `emph:${mark}`, open: mark, close: mark };
}

function render(tokens: Token[], grouped: boolean): string {
  let out = '';
  let open: Delim[] = [];
  const closeTo = (k: number) => {
    const closing = open.slice(k).reverse().map((d) => d.close).join('');
    open = open.slice(0, k);
    if (!closing) return;
    // Espaço no fim do trecho fica fora da marcação (`**a** b`, não `**a **b`); no código o espaço é do código.
    const ws = closing.startsWith('`') ? '' : out.match(/\s*$/)![0];
    out = out.slice(0, out.length - ws.length) + closing + ws;
  };
  for (const tok of tokens) {
    const target = delimsOf(tok.marks, grouped);
    // A marca que continua fica aberta (e tudo por fora dela); as novas abrem por dentro.
    let k = 0;
    while (k < open.length && target.some((d) => d.key === open[k]!.key)) k++;
    closeTo(k);
    // Trecho só de espaço não abre marcação (ficaria `=={green}==` vazio): só segue com as que já estão abertas.
    const blank = tok.text && !tok.body.trim() && !target.some((d) => d.key === 'code');
    const fresh = blank ? [] : target.filter((d) => !open.some((o) => o.key === d.key));
    if (fresh.length) {
      const lead = tok.text && !target.some((d) => d.key === 'code') ? tok.body.match(/^\s*/)![0] : '';
      out += lead + fresh.map((d) => d.open).join('') + tok.body.slice(lead.length);
      open = [...open, ...fresh];
    } else {
      out += tok.body;
    }
  }
  closeTo(0);
  return out;
}

function linkText(attrs: Record<string, unknown> = {}): string {
  if (typeof attrs.raw === 'string' && attrs.raw) return attrs.raw;
  const type = String(attrs.type ?? 'note_title');
  const ref = String(attrs.ref ?? '');
  const label = typeof attrs.label === 'string' && attrs.label ? `|${attrs.label}` : '';
  return `[[${type === 'note_title' ? ref : `${type}:${ref}`}${label}]]`;
}

/** O que o leitor enxerga em cada caractere (espaço não conta marca), para conferir a escrita. */
function seen(nodes: RichNode[]): string {
  const keys = (marks: RichMark[] = [], space: boolean) =>
    marks.filter((m) => !space || (m.type !== 'bold' && m.type !== 'italic')).map((m) => delim(m).key).sort().join(',');
  const parts: string[] = [];
  for (const n of nodes) {
    if (n.type === 'wikilink') parts.push(`L${linkText(n.attrs)}|${keys(n.marks, false)}`);
    else for (const ch of n.text ?? '') parts.push(`${ch}|${keys(n.marks, /\s/.test(ch))}`);
  }
  return parts.join('\u0001');
}

function inlineLine(nodes: RichNode[]): string {
  const tokens: Token[] = nodes.map((n) => {
    if (n.type === 'wikilink') return { body: linkText(n.attrs), text: false, marks: n.marks ?? [] };
    const body = n.text ?? '';
    // Negrito e itálico não aparecem num trecho só de espaço (e `** **` nem é negrito para o leitor).
    const code = (n.marks ?? []).some((m) => m.type === 'code');
    const marks = body.trim() || code ? n.marks ?? [] : (n.marks ?? []).filter((m) => m.type !== 'bold' && m.type !== 'italic');
    return { body, text: true, marks };
  });
  const nested = render(tokens, false);
  if (seen(inlineNodes(nested)) === seen(nodes)) return nested;
  return render(tokens, true);
}

/** Linhas do conteúdo de um bloco de texto (a quebra de linha manual vira linha nova). */
function inlineLines(content: RichNode[] = []): string[] {
  const groups: RichNode[][] = [[]];
  for (const n of content) {
    if (n.type === 'hardBreak') groups.push([]);
    else groups[groups.length - 1]!.push(n);
  }
  return groups.map(inlineLine);
}

function plainText(content: RichNode[] = []): string {
  return content.map((n) => (n.type === 'hardBreak' ? '\n' : n.text ?? '')).join('');
}

/**
 * Linhas de uma lista. O recuo escrito de cada item fica se ainda disser o mesmo ao reler (mais que o do item de
 * fora e não mais que o do anterior); senão vale o do anterior, ou 2 espaços além do item de fora.
 */
function listLines(list: RichNode, parent: number | null): string[] {
  const out: string[] = [];
  let prev: number | null = null;
  for (const item of list.content ?? []) {
    const raw = typeof item.attrs?.prefix === 'string' ? item.attrs.prefix : '';
    const parsed = raw.match(/^(\s*)([-*+]\s+)$/);
    const own = parsed ? parsed[1]!.length : null;
    const fits: boolean = own !== null && (parent === null || own > parent) && (prev === null || own <= prev);
    const indent: number = fits ? own! : prev ?? (parent === null ? 0 : parent + 2);
    const prefix = fits ? raw : ' '.repeat(indent) + (parsed ? parsed[2]! : '- ');
    const inner = ' '.repeat(indent + 2);
    const [first, ...rest] = item.content ?? [];
    const lines = first && first.type !== 'bulletList' ? blockLines(first, false) : [''];
    out.push(prefix + lines[0], ...lines.slice(1).map((l) => (l ? inner + l : l)));
    for (const r of first?.type === 'bulletList' ? [first, ...rest] : rest) {
      if (r.type === 'bulletList') out.push(...listLines(r, indent));
      else out.push(...blockLines(r, false).map((l) => (l ? inner + l : l)));
    }
    prev = indent;
  }
  return out;
}

function codeLines(node: RichNode, last: boolean): string[] {
  const attrs = node.attrs ?? {};
  const fromSource = typeof attrs.open === 'string' && nextCodeFence(attrs.open, '') !== '';
  const open = fromSource ? (attrs.open as string) : `\`\`\`${typeof attrs.language === 'string' ? attrs.language : ''}`;
  const fence = nextCodeFence(open, '');
  const text = plainText(node.content);
  // Bloco aberto até o fim (sem cerca de fechamento) continua assim enquanto for o último.
  const unclosed = fromSource && attrs.close == null && last;
  const lines = [open, ...(text ? text.split('\n') : unclosed ? [] : [''])];
  if (!unclosed) lines.push(typeof attrs.close === 'string' && fromSource ? attrs.close : fence);
  return lines;
}

function blockLines(node: RichNode, last: boolean): string[] {
  switch (node.type) {
    case 'heading': {
      const level = Math.min(Math.max(Number(node.attrs?.level) || 1, 1), 3);
      const raw = node.attrs?.prefix;
      const own = typeof raw === 'string' ? raw.match(/^(#{1,6})\s+$/) : null;
      const prefix = own && Math.min(own[1]!.length, 3) === level ? (raw as string) : `${'#'.repeat(level)} `;
      const lines = inlineLines(node.content);
      return [prefix + lines[0], ...lines.slice(1)];
    }
    case 'blockquote': {
      const content = node.content ?? [];
      // O fim da citação fecha o bloco de código aberto dentro dela (como ao ler).
      return content.flatMap((c, i) => blockLines(c, i === content.length - 1)).map((l) => (l ? `> ${l}` : '>'));
    }
    case 'bulletList':
      return listLines(node, null);
    case 'codeBlock':
      return codeLines(node, last);
    default:
      return inlineLines(node.content);
  }
}

/** O documento do editor de volta a markdown. */
export function docToMarkdown(doc: RichNode): string {
  const blocks = doc.content ?? [];
  return blocks.flatMap((b, i) => blockLines(b, i === blocks.length - 1)).join('\n');
}
