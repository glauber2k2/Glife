import { nextCodeFence } from '@glife/domain/links';

export interface DocumentBlock {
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
export function documentBlocks(text: string): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  let start = 0;
  let end = 0;
  let group = '';
  let fence = '';
  const finish = () => {
    if (group) blocks.push({ start, end, source: text.slice(start, end) });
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

export interface BlockSession {
  blocks: DocumentBlock[];
  index: number;
  tailLength: number;
}

export function blockAtOffset(body: string, offset: number): BlockSession {
  const blocks = documentBlocks(body);
  if (!blocks.length) blocks.push({ start: 0, end: body.length, source: body });
  const index = Math.max(0, blocks.findIndex((block) => block.end >= offset));
  return { blocks, index, tailLength: body.length - blocks[index]!.end };
}

export function replaceBlock(text: string, range: Pick<DocumentBlock, 'start' | 'end'>, replacement: string) {
  return text.slice(0, range.start) + replacement + text.slice(range.end);
}

export const inputText = (source: string) => source.replace(/\r\n?/g, '\n');

/** O campo usa LF. Mapeia só o trecho alterado para a origem, mesmo com quebras mistas. */
export function applyInputText(source: string, next: string, caretAfter?: number) {
  if (!source.includes('\r')) return next;
  const previous = inputText(source);
  if (previous === next) return source;
  let prefix = 0;
  let suffix = 0;
  const length = Math.min(previous.length, next.length);
  // Um mesmo LF visível pode ser LF ou CRLF na origem. A seleção informada junto
  // com o texto indica onde a edição terminou e, portanto, qual sufixo ficou intacto.
  const afterCaret = caretAfter === undefined ? 0 : Math.min(length, next.length - caretAfter);
  while (suffix < afterCaret && previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix++;
  while (prefix + suffix < length && previous[prefix] === next[prefix]) prefix++;
  while (prefix + suffix < length && previous[previous.length - suffix - 1] === next[next.length - suffix - 1]) suffix++;
  const rawOffset = (offset: number) => {
    let index = 0;
    for (let i = 0; i < offset; i++, index++) {
      if (source[index] === '\r' && source[index + 1] === '\n') index++;
    }
    return index;
  };
  return replaceBlock(source, { start: rawOffset(prefix), end: rawOffset(previous.length - suffix) }, next.slice(prefix, next.length - suffix));
}
