import { describe, expect, it } from 'vitest';

import { bibleSuggestion, bestSuggestions, canSuggest, matchByTitle, mergeSuggestions, type LinkSuggestion } from '../src/features/links/data/linkSuggestions';

const s = (type: LinkSuggestion['type'], ref: string): LinkSuggestion => ({ type, ref, title: ref, kind: type });

describe('matchByTitle', () => {
  it('ignora acentos e maiúsculas e respeita o limite', () => {
    const items = ['Reunião com pastor', 'Leitura', 'reuniao de pais'];
    expect(matchByTitle(items, 'REUNIAO', (x) => x, 5)).toEqual(['Reunião com pastor', 'reuniao de pais']);
    expect(matchByTitle(items, '', (x) => x, 2)).toEqual(['Reunião com pastor', 'Leitura']);
  });
});

describe('bibleSuggestion', () => {
  it('referência digitada vira sugestão com nome do livro por extenso', () => {
    expect(bibleSuggestion('mt 14:9')).toEqual({ type: 'bible', ref: 'Mt 14:9', title: 'Mateus 14:9', kind: 'Bíblia' });
  });

  it('aceita o prefixo bible:', () => {
    expect(bibleSuggestion('bible:Jo 3:16')?.ref).toBe('Jo 3:16');
  });

  it('texto que não é referência não sugere nada', () => {
    expect(bibleSuggestion('reunião')).toBeNull();
  });
});

describe('mergeSuggestions', () => {
  it('Bíblia primeiro e depois um de cada módulo, alternando, até o limite', () => {
    const notes = [s('note', 'n1'), s('note', 'n2'), s('note', 'n3')];
    const events = [s('event', 'e1'), s('event', 'e2')];
    const merged = mergeSuggestions(s('bible', 'Jo 3:16'), [notes, events], 5);
    expect(merged.map((x) => x.ref)).toEqual(['Jo 3:16', 'n1', 'e1', 'n2', 'e2']);
  });

  it('sem Bíblia e com grupos vazios', () => {
    expect(mergeSuggestions(null, [[], [s('tx', 't1')]], 5).map((x) => x.ref)).toEqual(['t1']);
  });
});

const t = (type: LinkSuggestion['type'], title: string): LinkSuggestion => ({ type, ref: title, title, kind: type });

describe('canSuggest', () => {
  it('só sugere a partir de 2 letras (sem contar espaços nem o prefixo de tipo)', () => {
    expect(canSuggest('')).toBe(false);
    expect(canSuggest('a')).toBe(false);
    expect(canSuggest(' a ')).toBe(false);
    expect(canSuggest('ab')).toBe(true);
    expect(canSuggest('event:r')).toBe(false);
    expect(canSuggest('event:re')).toBe(true);
  });
});

describe('bestSuggestions', () => {
  it('devolve só as 3 que mais combinam: igual > começa com > palavra começa com > contém', () => {
    const groups = [
      [t('note', 'Carreira'), t('note', 'Reunião de pais'), t('note', 'Reu')],
      [t('event', 'Grande reunião'), t('event', 'Reunião')],
    ];
    expect(bestSuggestions('reu', null, groups).map((x) => x.title)).toEqual(['Reu', 'Reunião', 'Reunião de pais']);
  });

  it('no empate, o título mais curto vem antes', () => {
    const groups = [[t('note', 'Leitura diária da manhã'), t('note', 'Leitura')]];
    expect(bestSuggestions('leit', null, groups).map((x) => x.title)).toEqual(['Leitura', 'Leitura diária da manhã']);
  });

  it('referência da Bíblia digitada vem primeiro', () => {
    const bible = bibleSuggestion('mt 5');
    const groups = [[t('note', 'Mt 5 estudo'), t('note', 'mt 5')]];
    expect(bestSuggestions('mt 5', bible, groups)[0]?.type).toBe('bible');
  });

  it('item que o módulo achou fora do título fica depois dos que combinam no título', () => {
    const groups = [[t('note', 'Sem relação'), t('note', 'Oração')]];
    expect(bestSuggestions('ora', null, groups).map((x) => x.title)).toEqual(['Oração', 'Sem relação']);
  });
});
