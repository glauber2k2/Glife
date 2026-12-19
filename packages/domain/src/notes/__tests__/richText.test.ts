import { describe, expect, it } from 'vitest';

import { docToMarkdown, markdownToDoc, wikilinkFromText, type RichNode } from '../richText.ts';

const roundTrip = (md: string) => docToMarkdown(markdownToDoc(md));
const p = (...content: RichNode[]): RichNode => (content.length ? { type: 'paragraph', content } : { type: 'paragraph' });
const text = (t: string, ...marks: RichNode['marks'] & object): RichNode => (marks.length ? { type: 'text', text: t, marks } : { type: 'text', text: t });
const doc = (...content: RichNode[]): RichNode => ({ type: 'doc', content });
const bold = { type: 'bold' } as const;
const italic = { type: 'italic' } as const;

describe('markdownToDoc → docToMarkdown devolve o mesmo texto', () => {
  const cases: [string, string][] = [
    ['vazio', ''],
    ['linhas e linhas vazias', 'um\n\ndois\n'],
    ['estilos de trecho', 'a **negrito** *itálico* ++sub++ ~~risco~~ `código` fim'],
    ['negrito e itálico juntos', '***os dois*** e **a *b* c**'],
    ['marca-texto nas cores', '==amarelo== =={green}verde== =={pink}**forte**=='],
    ['títulos', '# Um\n## Dois\n### Três\n#### Quatro\n#  Espaço'],
    ['citação', '> linha 1\n> linha 2\n>\nfora'],
    ['listas', '- um\n- dois\n  - dentro\n* estrela\n+ mais\n\n- outra lista'],
    ['listas com recuos variados', '  - começa recuada\n- volta\n    - fundo\n      - mais fundo\n   - meio'],
    ['blocos dentro da citação', '> - item\n> # título\n> ```\n> código\n> ```\n> texto'],
    ['código dentro de negrito', '**a `b` c**'],
    ['bloco de código', '```ts\nconst a = **1**;\n\n```\ndepois'],
    ['bloco de código com til', '~~~\nx\n~~~'],
    ['bloco de código aberto até o fim', '```\nsem fim'],
    ['links', 'ver [[note:3f1a2b3c-0000-4000-8000-000000000001]] e [[Jo 3:16]] e [[event:abc|Reunião]] e ![[media:x]]'],
    ['link dentro de negrito', '**a [[bible:Jo 3:16]] b**'],
    ['marcações sem par ficam como texto', 'a * b * c, 2**3, ==, [[ ]] e `solto'],
    ['numerada fica como texto', '1. um\n2. dois'],
  ];
  for (const [name, md] of cases) it(name, () => expect(roundTrip(md)).toBe(md));
});

describe('markdownToDoc', () => {
  it('esconde as marcações: o texto fica limpo, com marcas', () => {
    expect(markdownToDoc('a **b** c')).toEqual(doc(p(text('a '), text('b', bold), text(' c'))));
  });

  it('linhas viram blocos: título, citação, lista e código', () => {
    const d = markdownToDoc('# T\n> q\n- i\n```\nc\n```');
    expect(d.content!.map((n) => n.type)).toEqual(['heading', 'blockquote', 'bulletList', 'codeBlock']);
    expect(d.content![0]!.attrs).toMatchObject({ level: 1 });
    expect(d.content![3]!.content).toEqual([text('c')]);
  });

  it('recuo de lista vira lista dentro do item (desfazer o recuo funciona no editor)', () => {
    const [list] = markdownToDoc('- a\n  - b\n- c').content!;
    expect(list!.content!.map((i) => i.content!.map((n) => n.type))).toEqual([['paragraph', 'bulletList'], ['paragraph']]);
  });

  it('dentro da citação, lista, título e código são blocos de verdade', () => {
    const [quote] = markdownToDoc('> - a\n> # t\n> ```\n> x\n> ```').content!;
    expect(quote!.content!.map((n) => n.type)).toEqual(['bulletList', 'heading', 'codeBlock']);
  });

  it('#### vira o terceiro tamanho', () => {
    expect(markdownToDoc('#### x').content![0]!.attrs).toMatchObject({ level: 3 });
  });

  it('link vira um nó com tipo, referência e rótulo', () => {
    const [link] = markdownToDoc('[[event:abc|Reunião]]').content![0]!.content!;
    expect(link).toEqual({ type: 'wikilink', attrs: { type: 'event', ref: 'abc', label: 'Reunião', raw: '[[event:abc|Reunião]]' } });
  });

  it('marca-texto guarda o nome da cor (amarelo por padrão)', () => {
    const [a, b] = markdownToDoc('==a== =={blue}b==').content![0]!.content!.filter((n) => n.text !== ' ');
    expect(a!.marks).toEqual([{ type: 'highlight', attrs: { color: 'yellow' } }]);
    expect(b!.marks).toEqual([{ type: 'highlight', attrs: { color: 'blue' } }]);
  });
});

describe('docToMarkdown de documentos feitos no editor (sem atributos de origem)', () => {
  it('marcas aninhadas viram marcações que o markdown relê igual', () => {
    const d = doc(p(text('a ', italic), text('b', bold, italic), text(' c', italic)));
    const md = docToMarkdown(d);
    expect(md).toBe('*a* ***b*** *c*');
    expect(markdownToDoc(md)).toEqual(doc(p(text('a', italic), text(' '), text('b', bold, italic), text(' '), text('c', italic))));
  });

  it('espaço nas pontas fica fora das marcações', () => {
    expect(docToMarkdown(doc(p(text('a'), text(' b ', bold), text('c'))))).toBe('a **b** c');
  });

  it('trecho só de espaço não ganha marcação', () => {
    expect(docToMarkdown(doc(p(text('a', bold), text(' ', bold, italic), text('b', bold))))).toBe('**a** **b**');
  });

  it('negrito seguido de negrito e itálico', () => {
    expect(docToMarkdown(doc(p(text('a', bold), text('b', bold, italic))))).toBe('**a*****b***');
    expect(roundTrip('**a*****b***')).toBe('**a*****b***');
  });

  it('marca-texto: amarelo sem cor, demais com {cor}; outras marcas dentro', () => {
    const hl = (color: string) => ({ type: 'highlight', attrs: { color } }) as const;
    expect(docToMarkdown(doc(p(text('a', hl('yellow')), text('b', hl('green'), bold))))).toBe('==a===={green}**b**==');
  });

  it('título, lista, citação e código novos', () => {
    const d = doc(
      { type: 'heading', attrs: { level: 2 }, content: [text('T')] },
      { type: 'bulletList', content: [{ type: 'listItem', content: [p(text('i')), { type: 'bulletList', content: [{ type: 'listItem', content: [p(text('j'))] }] }] }] },
      { type: 'blockquote', content: [p(text('q')), p()] },
      { type: 'codeBlock', attrs: { language: null }, content: [text('x')] },
      { type: 'codeBlock', attrs: { language: 'js' } },
    );
    expect(docToMarkdown(d)).toBe('## T\n- i\n  - j\n> q\n>\n```\nx\n```\n```js\n\n```');
  });

  it('item tirado de dentro (recuo desfeito) não volta a ficar dentro ao reabrir', () => {
    const item = (t: string, prefix: string | null, ...more: RichNode[]): RichNode => ({ type: 'listItem', attrs: { prefix }, content: [p(text(t)), ...more] });
    const d = doc({ type: 'bulletList', content: [item('a', '- '), item('b', '  - ')] });
    expect(docToMarkdown(d)).toBe('- a\n- b');
    const nested = doc({ type: 'bulletList', content: [item('a', '- ', { type: 'bulletList', content: [item('b', '- ')] })] });
    expect(docToMarkdown(nested)).toBe('- a\n  - b');
  });

  it('link novo sai no formato [[tipo:ref]], com rótulo se houver', () => {
    const link = (label: string | null) => ({ type: 'wikilink', attrs: { type: 'note', ref: 'n1', label, raw: null } });
    expect(docToMarkdown(doc(p(link(null), text(' '), link('Ver'))))).toBe('[[note:n1]] [[note:n1|Ver]]');
  });

  it('quebra de linha dentro do parágrafo fecha as marcas antes', () => {
    expect(docToMarkdown(doc(p(text('a', bold), { type: 'hardBreak' }, text('b', bold))))).toBe('**a**\n**b**');
  });

  it('documento sem blocos vira texto vazio', () => {
    expect(docToMarkdown(doc())).toBe('');
  });
});

describe('wikilinkFromText', () => {
  it('lê [[tipo:ref]] e [[tipo:ref|rótulo]]', () => {
    expect(wikilinkFromText('[[note:n1]]')).toEqual({ type: 'wikilink', attrs: { type: 'note', ref: 'n1', label: null, raw: null } });
    expect(wikilinkFromText('[[bible:Jo 3:16|Jo]]')?.attrs).toMatchObject({ type: 'bible', ref: 'Jo 3:16', label: 'Jo' });
  });

  it('texto que não é link dá null', () => {
    expect(wikilinkFromText('nota')).toBeNull();
    expect(wikilinkFromText('[[ ]]')).toBeNull();
    expect(wikilinkFromText('[[note:x]] e mais')).toBeNull();
  });
});

describe('textos aleatórios', () => {
  const PARTS = ['**', '*', '++', '~~', '==', '=={green}', '`', 'a', 'b', ' ', '  ', '[[note:x]]', '[[Jo 3:16|v]]', '# ', '> ', '- ', '  - ', '\n', '```', '~~~', '1. '];
  let seed = 7;
  const rand = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  it('abrir e gravar sem editar não muda o que se vê, e a segunda gravação não muda o texto', () => {
    const fails: string[] = [];
    for (let i = 0; i < 3000; i++) {
      let md = '';
      for (let j = rand(14) + 1; j > 0; j--) md += PARTS[rand(PARTS.length)];
      const once = roundTrip(md);
      const same = JSON.stringify(markdownToDoc(once)) === JSON.stringify(markdownToDoc(md)) && roundTrip(once) === once;
      if (!same) fails.push(JSON.stringify(md));
    }
    expect(fails).toEqual([]);
  });
});

describe('formatação feita no editor, ao acaso', () => {
  const MARKS: NonNullable<RichNode['marks']> = [
    { type: 'bold' }, { type: 'italic' }, { type: 'underline' }, { type: 'strike' },
    { type: 'highlight', attrs: { color: 'yellow' } }, { type: 'highlight', attrs: { color: 'green' } },
  ];
  const TEXTS = ['a', 'bc', ' ', 'd e', ' f', 'g ', '  '];
  let seed = 11;
  const rand = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
  /** O que se vê: cada letra com as marcas dela (espaço sem marcas: o markdown não abre nem fecha marcação em espaço). */
  const look = (d: RichNode) => (d.content ?? []).flatMap((b) => (b.content ?? []).flatMap((n) => {
    if (n.type === 'wikilink') return [`L:${(n.marks ?? []).map((m) => JSON.stringify(m)).sort().join()}`];
    return [...(n.text ?? '')].map((ch) => `${ch}:${(ch.trim() ? n.marks ?? [] : []).map((m) => JSON.stringify(m)).sort().join()}`);
  }));

  it('reabrir a nota mostra a mesma formatação', () => {
    const fails: string[] = [];
    for (let i = 0; i < 5000; i++) {
      const content: RichNode[] = [];
      for (let j = rand(6) + 1; j > 0; j--) {
        const marks: NonNullable<RichNode['marks']> = [];
        for (const m of MARKS) if (rand(3) === 0 && !marks.some((x) => x.type === m.type)) marks.push(m);
        if (rand(8) === 0) content.push({ type: 'wikilink', attrs: { type: 'note', ref: 'n', label: null, raw: null }, ...(marks.length ? { marks } : {}) });
        else content.push({ type: 'text', text: TEXTS[rand(TEXTS.length)]!, ...(marks.length ? { marks } : {}) });
      }
      const d = doc(p(...content));
      const md = docToMarkdown(d);
      if (JSON.stringify(look(markdownToDoc(md))) !== JSON.stringify(look(d))) fails.push(`${md}  ⟸  ${JSON.stringify(content)}`);
    }
    expect(fails.slice(0, 10)).toEqual([]);
  });
});
