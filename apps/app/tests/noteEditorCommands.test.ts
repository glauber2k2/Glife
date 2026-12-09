import { describe, expect, it } from 'vitest';

import { applyCommand, linkQueryAt, type CommandResult, type EditorCommand } from '../src/features/notes/editor/commands';

/** Aplica o resultado e devolve o texto com o cursor/seleção marcado por | ou [ ]. */
function run(source: string, command: EditorCommand): string {
  const from = source.indexOf('[') >= 0 ? source.indexOf('[') : source.indexOf('|');
  const to = source.indexOf(']') >= 0 ? source.indexOf(']') - 1 : from;
  const text = source.replace('[', '').replace(']', '').replace('|', '');
  const r: CommandResult = applyCommand(text, { from, to }, command);
  let out = text;
  for (const c of [...r.changes].sort((a, b) => b.from - a.from)) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return r.selection.from === r.selection.to
    ? out.slice(0, r.selection.from) + '|' + out.slice(r.selection.from)
    : out.slice(0, r.selection.from) + '[' + out.slice(r.selection.from, r.selection.to) + ']' + out.slice(r.selection.to);
}

describe('applyCommand — estilos de trecho', () => {
  it('negrito envolve a seleção', () => {
    expect(run('um [dois] três', 'bold')).toBe('um **[dois]** três');
  });

  it('negrito de novo dentro do negrito tira as marcas', () => {
    expect(run('um **do|is** três', 'bold')).toBe('um do|is três');
  });

  it('itálico dentro de negrito acrescenta; tirar um mantém o outro', () => {
    expect(run('**[x]**', 'italic')).toBe('***[x]***');
    expect(run('***[x]***', 'italic')).toBe('**[x]**');
    expect(run('***[x]***', 'bold')).toBe('*[x]*');
  });

  it('sem seleção, formata a palavra do cursor', () => {
    expect(run('um do|is', 'italic')).toBe('um *do|is*');
  });

  it('sem seleção e sem palavra, abre o par e deixa o cursor no meio', () => {
    expect(run('fim |', 'underline')).toBe('fim ++|++');
  });
});

describe('applyCommand — marca-texto colorido', () => {
  it('amarelo usa == simples; outras cores levam {cor}', () => {
    expect(run('[a]', 'highlight:yellow')).toBe('==[a]==');
    expect(run('[a]', 'highlight:green')).toBe('=={green}[a]==');
  });

  it('trocar a cor de um marca-texto existente só troca a cor', () => {
    expect(run('==a|b==', 'highlight:pink')).toBe('=={pink}a|b==');
    expect(run('=={pink}a|b==', 'highlight:yellow')).toBe('==a|b==');
  });

  it('remover marca-texto tira as marcas', () => {
    expect(run('x =={blue}a|b== y', 'unhighlight')).toBe('x a|b y');
  });
});

describe('applyCommand — linhas', () => {
  it('títulos de três tamanhos trocam entre si e voltam ao normal', () => {
    expect(run('Ti|tulo', 'h1')).toBe('# Ti|tulo');
    expect(run('# Ti|tulo', 'h2')).toBe('## Ti|tulo');
    expect(run('## Ti|tulo', 'h3')).toBe('### Ti|tulo');
    expect(run('### Ti|tulo', 'h3')).toBe('Ti|tulo');
  });

  it('lista e citação em todas as linhas da seleção', () => {
    expect(run('[a\nb]', 'list')).toBe('- [a\n- b]');
    expect(run('- a|', 'list')).toBe('a|');
    expect(run('a|', 'quote')).toBe('> a|');
  });
});

describe('applyCommand — código', () => {
  it('seleção numa linha vira código em linha', () => {
    expect(run('rode [npm i] já', 'code')).toBe('rode `[npm i]` já');
  });

  it('várias linhas viram bloco de código', () => {
    expect(run('[a\nb]', 'code')).toBe('```\n[a\nb]\n```');
  });

  it('linha vazia abre um bloco com o cursor dentro', () => {
    expect(run('|', 'code')).toBe('```\n|\n```');
  });
});

describe('linkQueryAt', () => {
  it('acha o [[ aberto antes do cursor', () => {
    expect(linkQueryAt('ver [[reu', 9)).toEqual({ query: 'reu', from: 4, to: 9 });
  });

  it('inclui o ]] que já estiver logo depois', () => {
    expect(linkQueryAt('ver [[reu]]', 9)).toEqual({ query: 'reu', from: 4, to: 11 });
  });

  it('sem [[ aberto, ou link já fechado antes do cursor, não há consulta', () => {
    expect(linkQueryAt('ver reu', 7)).toBeNull();
    expect(linkQueryAt('[[a]] b', 7)).toBeNull();
  });
});
