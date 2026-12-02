import { describe, expect, it } from 'vitest';

import { documentBlocks, replaceBlock, applyInputText, blockAtOffset } from '../src/features/notes/components/documentBlocks';

import { parseInline, parseMarkdown } from '../src/features/notes/components/markdown';

it('exibe aliases de embeds e mantém código inline sem vínculos ativos', () => {
  const parts = parseInline('Veja ![[Plano#Seção|roteiro]] e `[[literal]]`');
  expect(parts.filter((p) => p.type === 'wikilink')).toEqual([{ type: 'wikilink', target: 'Plano#Seção', text: 'roteiro' }]);
  expect(parts.map((p) => p.text).join('')).toBe('Veja roteiro e [[literal]]');
});

const list = '  8) ação  \r\n    11. Outra';
const code = '```js\r\n[[inativo]]\r\n\r\nconst x = 1;\r\n```';
const source = `\r\n# Título 🪴  \r\n\r\n${list}\r\n\r\n${code}\r\n?!<marca> [[A#parte|Alias]]  \n`;

describe('intervalos de origem do documento', () => {
  it('mantém quebras e espaços de todos os blocos, inclusive no código cercado', () => {
    const blocks = documentBlocks(source);
    expect(blocks.map((b) => b.source)).toEqual(['# Título 🪴  ', list, code, '?!<marca> [[A#parte|Alias]]  ']);
    for (const block of blocks) {
      expect(source.slice(block.start, block.end)).toBe(block.source);
      expect(replaceBlock(source, block, block.source)).toBe(source);
    }
  });

  it('substitui somente o bloco selecionado pelos índices UTF-16', () => {
    const block = documentBlocks(source)[1]!;
    expect(replaceBlock(source, block, '  3. 📓  \n  4) B')).toBe(source.replace(list, '  3. 📓  \n  4) B'));
  });

  it('retoma o bloco vizinho na origem atual depois de o parágrafo ativo crescer e se dividir', () => {
    const edited = 'primeiro\n\nnovo\n\n# Outro\n\nFim';
    const start = edited.indexOf('# Outro');
    const session = blockAtOffset(edited, start);
    expect(session.blocks[session.index]).toEqual({ kind: 'heading', start, end: start + 7, source: '# Outro' });
    expect(session.tailLength).toBe('\n\nFim'.length);
    expect(blockAtOffset('', 0)).toMatchObject({ blocks: [{ start: 0, end: 0, source: '' }], index: 0 });
  });

  it.each([
    [1, 'A\nB'], [2, 'A\r\nB'],
  ] as const)('usa a posição %i da mudança para excluir só a quebra escolhida', (position, expected) => {
    expect(applyInputText('A\r\n\nB', 'A\nB', position)).toBe(expected);
  });

  it('distingue inserções idênticas antes e depois de uma quebra CRLF', () => {
    expect(applyInputText('A\r\nB', 'A\n\nB', 2)).toBe('A\n\r\nB');
    expect(applyInputText('A\r\nB', 'A\n\nB', 3)).toBe('A\r\n\nB');
  });

  it('conserva CRLF e LF fora da digitação quando o textarea normaliza as quebras', () => {
    expect(applyInputText('a\r\nb\nc\r\n', 'a\nb\nc!\n')).toBe('a\r\nb\nc!\r\n');
    expect(applyInputText('a\r\nb', 'a\nb')).toBe('a\r\nb');
  });
});

describe('código apresentado na página', () => {
  it('usa o fechamento do mesmo tamanho e deixa crases menores no texto', () => {
    expect(parseInline('Antes ```exemplo ``[[Jo 3:16]]`` fim``` depois')).toEqual([
      { type: 'text', text: 'Antes ' }, { type: 'code', text: 'exemplo ``[[Jo 3:16]]`` fim' }, { type: 'text', text: ' depois' },
    ]);
  });

  it('distingue uma linha de código inline de uma cerca, inclusive no começo da nota', () => {
    const inline = '```[[Jo 3:16]]```';
    const md = inline + '\n[[Ap 1]]\n\n```ts\n[[Jo 3:16]]\n```';
    expect(documentBlocks(md).map((block) => block.source)).toEqual([inline + '\n[[Ap 1]]', '```ts\n[[Jo 3:16]]\n```']);
    expect(parseMarkdown(md)).toEqual([
      { type: 'paragraph', inline: [{ type: 'code', text: '[[Jo 3:16]]' }, { type: 'text', text: ' ' }, { type: 'wikilink', target: 'Ap 1', text: 'Ap 1' }] },
      { type: 'code', text: '[[Jo 3:16]]' },
    ]);
  });
});
