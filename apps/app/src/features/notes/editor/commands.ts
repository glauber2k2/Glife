// Comandos da barra de formatação sobre o markdown cru: cada um devolve as mudanças (em posições do texto original) e
// a seleção final. Puro: o editor (CodeMirror) só aplica o resultado. As marcações seguem o preview de @glife/domain/links.
import type { HighlightColor } from '@glife/domain/bible';
import { previewPieces, type PreviewPiece, type PreviewStyle } from '@glife/domain/links';

export type EditorCommand =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'code'
  | 'h1' | 'h2' | 'h3' | 'list' | 'quote'
  | `highlight:${HighlightColor}` | 'unhighlight';

export interface Sel { from: number; to: number }
export interface Change { from: number; to: number; insert: string }
export interface CommandResult { changes: Change[]; selection: Sel }

const WRAP: Partial<Record<EditorCommand, { mark: string; style: PreviewStyle }>> = {
  bold: { mark: '**', style: 'bold' },
  italic: { mark: '*', style: 'italic' },
  underline: { mark: '++', style: 'underline' },
  strike: { mark: '~~', style: 'strike' },
};

const WORD = /[\p{L}\p{N}_-]/u;

/** Posição depois das mudanças. `assoc` 1: uma inserção na mesma posição empurra para depois; -1: fica antes. */
function mapPos(pos: number, changes: readonly Change[], assoc: 1 | -1): number {
  let delta = 0;
  for (const c of changes) {
    if (c.to < pos || (c.from === c.to && c.from === pos && assoc === 1) || (c.from < c.to && c.to <= pos)) {
      delta += c.insert.length - (c.to - c.from);
    } else if (c.from < pos && pos < c.to) {
      return c.from + delta + (assoc === 1 ? c.insert.length : 0);
    }
  }
  return pos + delta;
}

function result(changes: Change[], sel: Sel): CommandResult {
  return { changes, selection: { from: mapPos(sel.from, changes, 1), to: mapPos(sel.to, changes, sel.from === sel.to ? 1 : -1) } };
}

/** O trecho estilizado que contém a seleção, com as marcações em volta. */
function styledAround(text: string, sel: Sel, style: PreviewStyle): { piece: PreviewPiece; open: PreviewPiece; close: PreviewPiece } | null {
  const pieces = previewPieces(text);
  for (const piece of pieces) {
    if (piece.kind !== 'style' || piece.style !== style || piece.from > sel.from || sel.to > piece.to) continue;
    const open = pieces.find((p) => p.kind === 'hide' && p.to === piece.from);
    const close = pieces.find((p) => p.kind === 'hide' && p.from === piece.to);
    if (open && close) return { piece, open, close };
  }
  return null;
}

function unwrap(found: { open: PreviewPiece; close: PreviewPiece }, sel: Sel): CommandResult {
  const changes = [{ from: found.open.from, to: found.open.to, insert: '' }, { from: found.close.from, to: found.close.to, insert: '' }];
  return result(changes, sel);
}

function wrap(text: string, sel: Sel, open: string, close: string): CommandResult {
  let { from, to } = sel;
  if (from === to) {
    while (from > 0 && WORD.test(text[from - 1]!)) from--;
    while (to < text.length && WORD.test(text[to]!)) to++;
    if (from === to) return { changes: [{ from, to, insert: open + close }], selection: { from: from + open.length, to: from + open.length } };
  }
  const changes = [{ from, to: from, insert: open }, { from: to, to, insert: close }];
  return { changes, selection: { from: sel.from + open.length, to: sel.to + open.length } };
}

const lineStart = (text: string, pos: number) => text.lastIndexOf('\n', pos - 1) + 1;
const lineEnd = (text: string, pos: number) => {
  const i = text.indexOf('\n', pos);
  return i < 0 ? text.length : i;
};

/** Começos das linhas tocadas pela seleção. */
function lineStarts(text: string, sel: Sel): number[] {
  const out = [lineStart(text, sel.from)];
  for (let i = text.indexOf('\n', sel.from); i >= 0 && i < sel.to; i = text.indexOf('\n', i + 1)) out.push(i + 1);
  return out;
}

function heading(text: string, sel: Sel, level: 1 | 2 | 3): CommandResult {
  const changes = lineStarts(text, sel).map((start) => {
    const marker = text.slice(start, lineEnd(text, start)).match(/^#{1,6}\s+/)?.[0] ?? '';
    const current = marker.trim().length;
    return { from: start, to: start + marker.length, insert: current === level ? '' : `${'#'.repeat(level)} ` };
  });
  return result(changes, sel);
}

function prefix(text: string, sel: Sel, re: RegExp, insert: string): CommandResult {
  const starts = lineStarts(text, sel);
  const markers = starts.map((s) => text.slice(s, lineEnd(text, s)).match(re)?.[0] ?? '');
  const remove = markers.every((m) => m !== '');
  const changes = starts
    .map((s, i) => (remove ? { from: s, to: s + markers[i]!.length, insert: '' } : markers[i] ? null : { from: s, to: s, insert }))
    .filter((c): c is Change => c !== null);
  return result(changes, sel);
}

function code(text: string, sel: Sel): CommandResult {
  const inline = sel.from !== sel.to && !text.slice(sel.from, sel.to).includes('\n');
  if (inline) {
    const found = styledAround(text, sel, 'code');
    return found ? unwrap(found, sel) : wrap(text, sel, '`', '`');
  }
  const start = lineStart(text, sel.from);
  const end = lineEnd(text, sel.to);
  if (start === end) return { changes: [{ from: start, to: start, insert: '```\n\n```' }], selection: { from: start + 4, to: start + 4 } };
  return result([{ from: start, to: start, insert: '```\n' }, { from: end, to: end, insert: '\n```' }], sel);
}

function highlight(text: string, sel: Sel, color: HighlightColor | null): CommandResult {
  const found = styledAround(text, sel, 'highlight');
  if (!color) return found ? unwrap(found, sel) : { changes: [], selection: sel };
  const open = color === 'yellow' ? '==' : `=={${color}}`;
  if (!found) return wrap(text, sel, open, '==');
  return result([{ from: found.open.from, to: found.open.to, insert: open }], sel);
}

export function applyCommand(text: string, sel: Sel, command: EditorCommand): CommandResult {
  const style = WRAP[command];
  if (style) {
    const found = styledAround(text, sel, style.style);
    if (!found) return wrap(text, sel, style.mark, style.mark);
    // ***x*** é negrito e itálico: tirar um deixa o outro.
    if (found.open.to - found.open.from === 3 && (style.style === 'bold' || style.style === 'italic')) {
      const n = style.mark.length;
      return result([{ from: found.open.from, to: found.open.from + n, insert: '' }, { from: found.close.to - n, to: found.close.to, insert: '' }], sel);
    }
    return unwrap(found, sel);
  }
  if (command.startsWith('highlight:')) return highlight(text, sel, command.slice('highlight:'.length) as HighlightColor);
  switch (command) {
    case 'unhighlight': return highlight(text, sel, null);
    case 'h1': return heading(text, sel, 1);
    case 'h2': return heading(text, sel, 2);
    case 'h3': return heading(text, sel, 3);
    case 'list': return prefix(text, sel, /^\s*[-*+]\s+/, '- ');
    case 'quote': return prefix(text, sel, /^>\s?/, '> ');
    default: return code(text, sel);
  }
}

export interface LinkQuery { query: string; from: number; to: number }

/** `[[` aberto antes do cursor (na mesma linha): o que já foi digitado e o trecho que a escolha substitui. */
export function linkQueryAt(text: string, pos: number): LinkQuery | null {
  const m = text.slice(lineStart(text, pos), pos).match(/\[\[([^[\]\n]*)$/);
  if (!m) return null;
  return { query: m[1]!, from: pos - m[0].length, to: text.startsWith(']]', pos) ? pos + 2 : pos };
}
