import { describe, expect, it } from 'vitest';

import { bibleSuggestion, matchByTitle, mergeSuggestions, type LinkSuggestion } from '../src/features/links/data/linkSuggestions';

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
