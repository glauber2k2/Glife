// Preview "sem símbolos" do markdown das notas: diz, para cada trecho do texto, o que o editor esconde (marcações),
// o que estiliza e quais links viram chip. O texto nunca muda — só a apresentação. Puro: usado pelo editor (DOM),
// pela cópia "texto limpo" e pelos testes.
import { HIGHLIGHT_COLORS, type HighlightColor } from '../bible/index.ts';
import { nextCodeFence } from './markdownCode.ts';

export type PreviewStyle =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'highlight' | 'code'
  | 'h1' | 'h2' | 'h3' | 'quote' | 'codeblock';

export interface PreviewLink {
  /** tipo do `[[tipo:ref]]`; `note_title` para o formato antigo `[[Título]]` */
  type: string;
  ref: string;
  label?: string;
}

export interface PreviewPiece {
  from: number;
  to: number;
  /** hide: marcação escondida · style: trecho formatado · link/bullet: trecho atômico desenhado · line: estilo da linha */
  kind: 'hide' | 'style' | 'link' | 'line' | 'bullet';
  style?: PreviewStyle;
  color?: HighlightColor;
  link?: PreviewLink;
}

const COLORS = new Set<string>(HIGHLIGHT_COLORS);

const WRAPS: { mark: string; style: PreviewStyle }[] = [
  { mark: '**', style: 'bold' },
  { mark: '++', style: 'underline' },
  { mark: '~~', style: 'strike' },
  { mark: '==', style: 'highlight' },
  { mark: '*', style: 'italic' },
];

const LINK_RE = /^\[\[([^[\]\n]+?)\]\]/;
const TYPED_RE = /^([a-z_]+):(.+)$/;

/** O conteúdo de uma marcação não começa nem termina com espaço (`2 * 3 * 4` não é itálico). */
const tight = (s: string) => s.length > 0 && !/^\s/.test(s) && !/\s$/.test(s);

function parseLink(inner: string): PreviewLink {
  const pipe = inner.indexOf('|');
  const target = (pipe >= 0 ? inner.slice(0, pipe) : inner).trim();
  const label = pipe >= 0 ? inner.slice(pipe + 1).trim() : '';
  const typed = target.match(TYPED_RE);
  const link: PreviewLink = typed ? { type: typed[1]!, ref: typed[2]!.trim() } : { type: 'note_title', ref: target };
  if (label) link.label = label;
  return link;
}

/** Trechos de um pedaço de linha (sem quebras), a partir de `base`. */
function inline(text: string, base: number, out: PreviewPiece[]) {
  let i = 0;
  while (i < text.length) {
    const rest = text.slice(i);
    const at = base + i;
    if (rest[0] === '`') {
      const close = rest.indexOf('`', 1);
      if (close > 1) {
        out.push({ from: at, to: at + 1, kind: 'hide' }, { from: at + 1, to: at + close, kind: 'style', style: 'code' }, { from: at + close, to: at + close + 1, kind: 'hide' });
        i += close + 1;
        continue;
      }
    }
    if (rest.startsWith('[[')) {
      const m = rest.match(LINK_RE);
      if (m && m[1]!.trim()) {
        out.push({ from: at, to: at + m[0].length, kind: 'link', link: parseLink(m[1]!) });
        i += m[0].length;
        continue;
      }
    }
    // ***x***: negrito e itálico no mesmo trecho (o itálico aplicado dentro de um negrito).
    const both = rest.match(/^\*\*\*([^*\n]+)\*\*\*/);
    if (both && tight(both[1]!)) {
      const end = at + both[0].length;
      out.push(
        { from: at, to: at + 3, kind: 'hide' },
        { from: at + 3, to: end - 3, kind: 'style', style: 'bold' },
        { from: at + 3, to: end - 3, kind: 'style', style: 'italic' },
      );
      inline(both[1]!, at + 3, out);
      out.push({ from: end - 3, to: end, kind: 'hide' });
      i += both[0].length;
      continue;
    }
    const wrap = WRAPS.find((w) => rest.startsWith(w.mark) && !(w.mark === '*' && rest.startsWith('**')));
    if (wrap) {
      const open = wrap.mark.length;
      let lead = open;
      let color: HighlightColor | undefined;
      if (wrap.style === 'highlight') {
        const c = rest.slice(open).match(/^\{([a-z]+)\}/);
        if (c && COLORS.has(c[1]!)) { color = c[1] as HighlightColor; lead += c[0].length; }
        color ??= 'yellow';
      }
      const close = rest.indexOf(wrap.mark, lead + 1);
      const content = close > 0 ? rest.slice(lead, close) : '';
      if (close > 0 && tight(content)) {
        out.push({ from: at, to: at + lead, kind: 'hide' });
        const piece: PreviewPiece = { from: at + lead, to: at + close, kind: 'style', style: wrap.style };
        if (color) piece.color = color;
        out.push(piece);
        inline(content, at + lead, out);
        out.push({ from: at + close, to: at + close + open, kind: 'hide' });
        i += close + open;
        continue;
      }
    }
    i++;
  }
}

/** Trechos de uma linha só (sem título, citação ou lista no começo), em ordem de posição. */
export function inlinePieces(text: string): PreviewPiece[] {
  const out: PreviewPiece[] = [];
  inline(text, 0, out);
  return out.sort((a, b) => a.from - b.from);
}

/** Todos os trechos do documento, em ordem de posição (o estilo de linha vem antes do resto na mesma posição). */
export function previewPieces(markdown: string): PreviewPiece[] {
  const out: PreviewPiece[] = [];
  let fence = '';
  let offset = 0;
  for (const line of markdown.split('\n')) {
    const next = nextCodeFence(line, fence);
    const isFence = next !== fence || (fence !== '' && next === '');
    if (fence || isFence) {
      out.push({ from: offset, to: offset, kind: 'line', style: 'codeblock' });
      if (isFence && line.length) out.push({ from: offset, to: offset + line.length, kind: 'hide' });
    } else {
      const heading = line.match(/^(#{1,6})\s+/);
      const quote = !heading && line.match(/^>\s?/);
      const bullet = !heading && !quote && line.match(/^(\s*)[-*+]\s+/);
      let start = 0;
      if (heading) {
        const level = Math.min(heading[1]!.length, 3);
        out.push({ from: offset, to: offset, kind: 'line', style: `h${level}` as PreviewStyle }, { from: offset, to: offset + heading[0].length, kind: 'hide' });
        start = heading[0].length;
      } else if (quote) {
        out.push({ from: offset, to: offset, kind: 'line', style: 'quote' }, { from: offset, to: offset + quote[0].length, kind: 'hide' });
        start = quote[0].length;
      } else if (bullet) {
        out.push({ from: offset + bullet[1]!.length, to: offset + bullet[0].length, kind: 'bullet' });
        start = bullet[0].length;
      }
      inline(line.slice(start), offset + start, out);
    }
    fence = next;
    offset += line.length + 1;
  }
  return out.sort((a, b) => a.from - b.from || (a.kind === 'line' ? -1 : 0) - (b.kind === 'line' ? -1 : 0));
}

/** Texto limpo para copiar: sem marcações, links pelo título (ou rótulo, ou referência), cercas de código fora. */
export function markdownToPlain(markdown: string, titleOf: (type: string, ref: string) => string | undefined): string {
  const lineStarts = new Set<number>([0]);
  for (let i = 0; i < markdown.length; i++) if (markdown[i] === '\n') lineStarts.add(i + 1);
  const wholeLine = (p: PreviewPiece) => lineStarts.has(p.from) && (p.to === markdown.length || markdown[p.to] === '\n');
  let out = '';
  let pos = 0;
  for (const p of previewPieces(markdown)) {
    if (p.from < pos) continue;
    if (p.kind === 'hide') {
      out += markdown.slice(pos, p.from);
      pos = p.to;
      // Linha que era só marcação (cerca de código) sai inteira, com a quebra.
      if (wholeLine(p) && p.to > p.from) {
        if (markdown[pos] === '\n') pos++;
        else if (out.endsWith('\n')) out = out.slice(0, -1);
      }
    } else if (p.kind === 'link' && p.link) {
      out += markdown.slice(pos, p.from) + (p.link.label ?? titleOf(p.link.type, p.link.ref) ?? p.link.ref);
      pos = p.to;
    }
  }
  return out + markdown.slice(pos);
}
