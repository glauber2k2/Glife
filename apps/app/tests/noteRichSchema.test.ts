import { docToMarkdown, markdownToDoc } from '@glife/domain/notes';
import { getSchema } from '@tiptap/core';
import { Node as PMNode } from '@tiptap/pm/model';
import { describe, expect, it } from 'vitest';

import { LINK_INPUT, noteExtensions } from '@/features/notes/editor/richExtensions';

const schema = getSchema(noteExtensions({ placeholder: '', maxLength: 1000, toMarkdown: () => '', label: (a) => a.ref, open: () => {} }));

/** Passa o markdown pelo esquema do editor (o que ele aceita, e com quais atributos) e volta. */
const throughEditor = (md: string) => {
  const node = PMNode.fromJSON(schema, markdownToDoc(md));
  node.check();
  return docToMarkdown(node.toJSON());
};

describe('esquema do editor de notas', () => {
  const cases = [
    '',
    'um\n\ndois',
    'a **negrito** *itálico* ++sub++ ~~risco~~ `código` ***os dois***',
    '==amarelo== =={green}verde== =={pink}**forte**==',
    '# Um\n## Dois\n### Três\n#### Quatro\n#  Espaço',
    '> citação\n>\n> outra',
    '- um\n  - dentro\n* estrela\n+ mais',
    '  - recuada\n- volta\n    - fundo\n      - mais\n   - meio',
    '> - item\n> # título\n> ```\n> código\n> ```\n> texto',
    '**a `b` c** e ==`x`==',
    '```ts\nconst a = 1;\n\n```\ndepois\n~~~\nx\n~~~',
    '```\naberto até o fim',
    'ver [[note:3f1a2b3c-0000-4000-8000-000000000001]] e [[Jo 3:16]] e **[[event:abc|Reunião]]**',
  ];
  for (const md of cases) it(`guarda tudo: ${JSON.stringify(md).slice(0, 40)}`, () => expect(throughEditor(md)).toBe(md));

  it('não tem lista numerada nem linha horizontal (o markdown das notas não guarda)', () => {
    expect(schema.nodes.orderedList).toBeUndefined();
    expect(schema.nodes.horizontalRule).toBeUndefined();
    expect(schema.marks.link).toBeUndefined();
  });

  it('digitar [[tipo:ref]] troca o trecho inteiro pelo chip (sem grupo de captura)', () => {
    const m = 'ver [[note:x]]'.match(LINK_INPUT);
    expect(m?.[0]).toBe('[[note:x]]');
    expect(m).toHaveLength(1);
    expect('ver [[ ]]'.match(LINK_INPUT)).toBeNull();
  });
});
