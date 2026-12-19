import { describe, expect, it } from 'vitest';

import { linkQueryAt, wordAround } from '../src/features/notes/editor/commands';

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

describe('wordAround', () => {
  it('acha a palavra em volta do cursor, com acento', () => {
    expect(wordAround('uma ação boa', 6)).toEqual({ from: 4, to: 8 });
    expect(wordAround('uma ação boa', 4)).toEqual({ from: 4, to: 8 });
  });

  it('cursor entre espaços não tem palavra', () => {
    expect(wordAround('a  b', 2)).toBeNull();
    expect(wordAround('', 0)).toBeNull();
  });
});
