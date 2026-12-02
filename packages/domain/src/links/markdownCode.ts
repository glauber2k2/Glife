/** Grupos de crases inteiros. Cada abertura usa o próximo grupo do mesmo tamanho. */
export function inlineCodeSpans(text: string) {
  const runs: { start: number; size: number; closing: number }[] = [];
  const previous = new Map<number, number>();
  for (const match of text.matchAll(/`+/g)) {
    const size = match[0].length;
    const last = previous.get(size);
    if (last !== undefined) runs[last]!.closing = runs.length;
    previous.set(size, runs.length);
    runs.push({ start: match.index, size, closing: -1 });
  }
  const spans: { start: number; end: number; size: number }[] = [];
  for (let i = 0; i < runs.length; i++) {
    const { start, size, closing } = runs[i]!;
    if (closing < 0) continue;
    spans.push({ start, end: runs[closing]!.start + size, size });
    i = closing;
  }
  return spans;
}

export function nextCodeFence(line: string, opening: string): string {
  const match = /^\s*(`{3,}|~{3,})/.exec(line);
  if (!match) return opening;
  const marker = match[1]!;
  if (opening) return marker.startsWith(opening) && line.trim() === marker ? '' : opening;
  // A informação de uma cerca de crases não pode conter outra crase.
  return marker[0] === '`' && line.slice(match[0].length).includes('`') ? '' : marker;
}

export interface MarkdownBlock {
  kind: 'heading' | 'bullet' | 'number' | 'quote' | 'paragraph' | 'code';
  start: number;
  end: number;
  source: string;
}

function lineKind(line: string) {
  if (!line.trim()) return 'space';
  if (/^#{1,6}\s/.test(line)) return 'heading';
  if (/^\s*[-*+]\s/.test(line)) return 'bullet';
  if (/^\s*\d+[.)]\s/.test(line)) return 'number';
  if (/^\s*>/.test(line)) return 'quote';
  return 'paragraph';
}

/** As quebras que separam blocos ficam no documento, fora das regiões editáveis. */
export function markdownBlocks(text: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let start = 0;
  let end = 0;
  let group: MarkdownBlock['kind'] | '' = '';
  let fence = '';
  const finish = () => {
    if (group) blocks.push({ kind: group, start, end, source: text.slice(start, end) });
    group = '';
  };
  for (const match of text.matchAll(/[^\r\n]*(?:\r\n|\r|\n|$)/g)) {
    if (!match[0]) break;
    const line = match[0].replace(/[\r\n]+$/, '');
    const offset = match.index;
    const insideFence = !!fence;
    fence = nextCodeFence(line, fence);
    if (insideFence) {
      end = offset + line.length;
      if (!fence) finish();
      continue;
    }
    const kind = fence ? 'code' : lineKind(line);
    if (group !== kind || kind === 'heading') finish();
    if (kind === 'space') continue;
    if (!group) start = offset;
    group = kind;
    end = offset + line.length;
  }
  finish();
  return blocks;
}

/** Conteúdo literal de um bloco já classificado como código. */
export function fencedCodeText(block: MarkdownBlock): string {
  const [first, ...lines] = block.source.split(/\r\n|[\r\n]/);
  const fence = nextCodeFence(first!, '');
  if (lines.length && !nextCodeFence(lines[lines.length - 1]!, fence)) lines.pop();
  return lines.join('\n');
}

function maskInline(text: string): string {
  const spans = inlineCodeSpans(text);
  if (!spans.length) return text;
  const pieces: string[] = [];
  let offset = 0;
  for (const { start, end } of spans) {
    pieces.push(text.slice(offset, start), blankCode(text.slice(start, end)));
    offset = end;
  }
  return pieces.join('') + text.slice(offset);
}

const blankCode = (text: string) => text.replace(/[^\r\n]/g, ' ');

/** Preserva as posições UTF-16 e os limites entre blocos ao remover código da busca de vínculos. */
export function maskMarkdownCode(text: string): string {
  if (!text.includes('`') && !text.includes('~~~')) return text;
  const pieces: string[] = [];
  let offset = 0;
  for (const block of markdownBlocks(text)) {
    let masked: string;
    if (block.kind === 'code') masked = blankCode(block.source);
    else if (block.kind === 'bullet' || block.kind === 'number') masked = block.source.replace(/[^\r\n]+/g, maskInline);
    else masked = maskInline(block.source);
    pieces.push(text.slice(offset, block.start), masked);
    offset = block.end;
  }
  return pieces.join('') + text.slice(offset);
}
