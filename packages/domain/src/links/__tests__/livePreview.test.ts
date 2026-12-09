import { describe, expect, it } from 'vitest';

import { markdownToPlain, previewPieces, type PreviewPiece } from '../index.ts';

const N1 = 'aaaa0000-0000-4000-8000-000000000001';
const brief = (pieces: PreviewPiece[]) => pieces.map((p) => `${p.kind}${p.style ? `:${p.style}` : ''}[${p.from},${p.to}]`);

describe('previewPieces', () => {
  it('negrito esconde as duas marcações e estiliza o meio', () => {
    expect(brief(previewPieces('**a**'))).toEqual(['hide[0,2]', 'style:bold[2,3]', 'hide[3,5]']);
  });

  it('itálico aberto (ainda sem fechar) não esconde nada', () => {
    expect(previewPieces('*tal coisa')).toEqual([]);
  });

  it('fechar o itálico formata na hora', () => {
    expect(brief(previewPieces('*tal coisa*'))).toEqual(['hide[0,1]', 'style:italic[1,10]', 'hide[10,11]']);
  });

  it('marca-texto colorido esconde a cor e guarda a cor no trecho', () => {
    const pieces = previewPieces('=={green}x==');
    expect(brief(pieces)).toEqual(['hide[0,9]', 'style:highlight[9,10]', 'hide[10,12]']);
    expect(pieces[1]!.color).toBe('green');
  });

  it('marca-texto sem cor é amarelo; cor desconhecida não é cor', () => {
    expect(previewPieces('==x==')[1]!.color).toBe('yellow');
    expect(brief(previewPieces('=={roxo}x=='))).toEqual(['hide[0,2]', 'style:highlight[2,9]', 'hide[9,11]']);
  });

  it('títulos de três tamanhos: linha com nível e marca escondida', () => {
    expect(brief(previewPieces('# T'))).toEqual(['line:h1[0,0]', 'hide[0,2]']);
    expect(brief(previewPieces('### T'))).toEqual(['line:h3[0,0]', 'hide[0,4]']);
  });

  it('link tipado vira um único trecho atômico com o alvo', () => {
    const md = `ver [[note:${N1}]]`;
    const [p] = previewPieces(md);
    expect(p).toMatchObject({ kind: 'link', from: 4, to: md.length, link: { type: 'note', ref: N1 } });
  });

  it('link com rótulo guarda o rótulo', () => {
    expect(previewPieces('[[bible:Mt 14:9|Mateus]]')[0]!.link).toEqual({ type: 'bible', ref: 'Mt 14:9', label: 'Mateus' });
  });

  it('nada é formatado dentro de código em linha', () => {
    expect(brief(previewPieces('`a*b*`'))).toEqual(['hide[0,1]', 'style:code[1,5]', 'hide[5,6]']);
  });

  it('bloco de código esconde as cercas e não formata o conteúdo', () => {
    const md = '```js\na*b*\n```';
    expect(brief(previewPieces(md))).toEqual(['line:codeblock[0,0]', 'hide[0,5]', 'line:codeblock[6,6]', 'line:codeblock[11,11]', 'hide[11,14]']);
  });

  it('marcações erradas mostram o texto cru, sem sumir letras', () => {
    expect(previewPieces('2 * 3 = 6 e 4 * 5')).toEqual([]);
    expect(previewPieces('== sem fechar')).toEqual([]);
  });

  it('negrito e itálico juntos (***x***) escondem as seis marcas', () => {
    expect(brief(previewPieces('***x***'))).toEqual(['hide[0,3]', 'style:bold[3,4]', 'style:italic[3,4]', 'hide[4,7]']);
  });

  it('lista: o marcador vira bolinha (trecho atômico)', () => {
    expect(brief(previewPieces('- item'))).toEqual(['bullet[0,2]']);
  });
});

describe('markdownToPlain', () => {
  it('tira marcações e troca links pelo título', () => {
    expect(markdownToPlain(`**a** [[note:${N1}]] =={pink}b==`, () => 'Nota')).toBe('a Nota b');
  });

  it('link sem título conhecido usa o rótulo ou a referência', () => {
    expect(markdownToPlain('[[bible:Jo 3:16]] e [[note:x|Rótulo]]', () => undefined)).toBe('Jo 3:16 e Rótulo');
  });

  it('títulos, listas e cercas de código saem limpos', () => {
    expect(markdownToPlain('# T\n- a\n```\ncode *x*\n```', () => undefined)).toBe('T\n- a\ncode *x*');
  });
});
