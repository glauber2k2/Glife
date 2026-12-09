import { describe, expect, it } from 'vitest';

import { noteExcerpt } from '../src/features/notes/components/excerpt';
import { parseInline, parseMarkdown } from '../src/shared/lib/markdown';

describe('formatos de trecho no markdown', () => {
  it('lê itálico, sublinhado, tachado e marca-texto sem confundir com negrito', () => {
    expect(parseInline('a **b** *c* ++d++ ~~e~~ ==f==')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'bold', text: 'b' },
      { type: 'text', text: ' ' },
      { type: 'italic', text: 'c' },
      { type: 'text', text: ' ' },
      { type: 'underline', text: 'd' },
      { type: 'text', text: ' ' },
      { type: 'strike', text: 'e' },
      { type: 'text', text: ' ' },
      { type: 'highlight', text: 'f' },
    ]);
  });

  it('título e subtítulo viram níveis 1 e 2', () => {
    expect(parseMarkdown('# A\n## B').map((b) => (b.type === 'heading' ? b.level : 0))).toEqual([1, 2]);
  });

  it('a prévia da lista tira as marcações novas', () => {
    expect(noteExcerpt('++sub++ ==marca== ~~fora~~')).toBe('sub marca fora');
  });

  it('a prévia mostra links pelo nome: passagem por extenso, rótulo, ou o tipo do item', () => {
    const id = 'aaaa0000-0000-4000-8000-000000000001';
    expect(noteExcerpt(`ver [[bible:Mt 14:9]], [[note:${id}|ata]] e [[event:${id}]]`)).toBe('ver Mateus 14:9, ata e evento');
    expect(noteExcerpt('=={green}verde== `cod` [[Antiga]]')).toBe('verde cod Antiga');
  });
});
