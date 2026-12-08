import { fencedCodeText, inlineCodeSpans, markdownBlocks } from '@glife/domain/links';

// Markdown mínimo (modo Ler das notas e respostas do Glife): títulos (# título, ## subtítulo), parágrafos, listas, citações; **negrito**, *itálico*,
// ++sublinhado++, ~~tachado~~, ==marca-texto==, [[vínculos]] e links http(s). Os estilos de trecho não se aninham.
// Tudo vira dados (nunca HTML): a tela decide como desenhar, sem risco de injeção.

/** Estilos de trecho e a marcação que os envolve (a barra de formatação usa a mesma tabela). */
export const INLINE_MARKS = { bold: '**', italic: '*', underline: '++', strike: '~~', highlight: '==' } as const;
export type InlineStyle = keyof typeof INLINE_MARKS;
const STYLE_GROUPS: InlineStyle[] = ['bold', 'italic', 'underline', 'strike', 'highlight'];

export type Inline =
  | { type: 'text' | 'code'; text: string }
  | { type: InlineStyle; text: string }
  | { type: 'wikilink'; target: string; text: string }
  | { type: 'link'; url: string; text: string };

export type Block =
  | { type: 'code'; text: string }
  | { type: 'heading'; level: number; inline: Inline[] }
  | { type: 'paragraph'; inline: Inline[] }
  | { type: 'list'; ordered: boolean; items: Inline[][] }
  | { type: 'quote'; inline: Inline[]; cite: string | null };

// Grupos 1–5: negrito, itálico, sublinhado, tachado, marca-texto (** antes de *); 6–7 vínculo; 8–9 link.
const INLINE_RE =
  /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\+\+([^+\n]+)\+\+|~~([^~\n]+)~~|==([^=\n]+)==|!?\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g;

function parseMarks(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  const push = (t: string) => {
    if (!t) return;
    const prev = out.at(-1);
    if (prev?.type === 'text') prev.text += t;
    else out.push({ type: 'text', text: t });
  };
  for (const m of text.matchAll(INLINE_RE)) {
    push(text.slice(last, m.index));
    const styled = STYLE_GROUPS.findIndex((_, i) => m[i + 1] !== undefined);
    if (styled !== -1) out.push({ type: STYLE_GROUPS[styled]!, text: m[styled + 1]! });
    else if (m[6] !== undefined) out.push({ type: 'wikilink', target: m[6].trim(), text: (m[7] ?? m[6]).trim() });
    else out.push({ type: 'link', text: m[8]!, url: m[9]! });
    last = m.index + m[0].length;
  }
  push(text.slice(last));
  return out;
}

export function parseInline(text: string): Inline[] {
  const codes = inlineCodeSpans(text);
  if (!codes.length) return parseMarks(text);
  const out: Inline[] = [];
  let offset = 0;
  for (const { start, end, size } of codes) {
    for (const part of parseMarks(text.slice(offset, start))) out.push(part);
    out.push({ type: 'code', text: text.slice(start + size, end - size) });
    offset = end;
  }
  return out.concat(parseMarks(text.slice(offset)));
}

/** "texto — Romanos 8:39" → cita separada no fim da citação. */
const CITE = /^(.*\S)\s+[—–]\s+([^—–]+)$/;

export function parseMarkdown(md: string): Block[] {
  return markdownBlocks(md).map((block): Block => {
    if (block.kind === 'code') return { type: 'code', text: fencedCodeText(block) };
    const lines = block.source.split(/\r\n|[\r\n]/);
    switch (block.kind) {
      case 'heading': {
        const marks = /^#+/.exec(block.source)![0];
        return { type: 'heading', level: marks.length, inline: parseInline(block.source.slice(marks.length).trim()) };
      }
      case 'number':
      case 'bullet':
        return {
          type: 'list', ordered: block.kind === 'number',
          items: lines.map((line) => parseInline(line.replace(/^\s*(?:\d+[.)]|[-*+])\s+/, ''))),
        };
      case 'quote': {
        const text = lines.map((line) => line.replace(/^\s*>\s?/, '')).join(' ').trim();
        const cite = text.match(CITE);
        return { type: 'quote', inline: parseInline(cite ? cite[1]! : text), cite: cite ? cite[2]!.trim() : null };
      }
      case 'paragraph':
        return { type: 'paragraph', inline: parseInline(lines.map((line) => line.trim()).join(' ')) };
    }
  });
}
