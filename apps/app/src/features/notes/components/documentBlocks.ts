import { markdownBlocks as documentBlocks, type MarkdownBlock as DocumentBlock } from '@glife/domain/links';

export { documentBlocks, type DocumentBlock };

export interface BlockSession {
  blocks: DocumentBlock[];
  index: number;
  tailLength: number;
}

export function blockAtOffset(body: string, offset: number): BlockSession {
  const blocks = documentBlocks(body);
  if (!blocks.length) blocks.push({ kind: 'paragraph', start: 0, end: body.length, source: body });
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
