// Comandos da barra de formatação (os nomes que o app manda pela ponte do editor) e regras puras sobre o texto de
// um bloco: o `[[` aberto antes do cursor e a palavra sob o cursor. O editor (TipTap) aplica a formatação.
import type { HighlightColor } from '@glife/domain/bible';

export type EditorCommand =
  | 'bold' | 'italic' | 'underline' | 'strike' | 'code'
  | 'h1' | 'h2' | 'h3' | 'list' | 'quote'
  | `highlight:${HighlightColor}` | 'unhighlight';

export interface LinkQuery { query: string; from: number; to: number }

/** `[[` aberto antes do cursor (no mesmo bloco): o que já foi digitado e o trecho que a escolha substitui. */
export function linkQueryAt(text: string, pos: number): LinkQuery | null {
  const lineStart = text.lastIndexOf('\n', pos - 1) + 1;
  const m = text.slice(lineStart, pos).match(/\[\[([^[\]\n]*)$/);
  if (!m) return null;
  return { query: m[1]!, from: pos - m[0].length, to: text.startsWith(']]', pos) ? pos + 2 : pos };
}

const WORD = /[\p{L}\p{N}_-]/u;

/** A palavra em volta do cursor (formatar sem seleção formata a palavra, como antes); fora de palavra, null. */
export function wordAround(text: string, pos: number): { from: number; to: number } | null {
  let from = pos;
  let to = pos;
  while (from > 0 && WORD.test(text[from - 1]!)) from--;
  while (to < text.length && WORD.test(text[to]!)) to++;
  return from < to ? { from, to } : null;
}
