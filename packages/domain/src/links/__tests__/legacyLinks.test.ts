import { describe, expect, it } from 'vitest';

import { convertLegacyWikilinks, formatWikilink } from '../index.ts';

const N1 = 'aaaa0000-0000-4000-8000-000000000001';
const byTitle = (title: string) => (title.toLowerCase() === 'reunião com pastor' ? N1 : null);

describe('formatWikilink', () => {
  it('nota pelo id e Bíblia pela referência legível', () => {
    expect(formatWikilink({ type: 'note', ref: N1 })).toBe(`[[note:${N1}]]`);
    expect(formatWikilink({ type: 'bible', ref: 'MAT.14.9' })).toBe('[[bible:Mt 14:9]]');
  });
});

describe('convertLegacyWikilinks', () => {
  it('título de nota existente vira [[note:id]]', () => {
    expect(convertLegacyWikilinks('ver [[Reunião com pastor]] hoje', byTitle)).toBe(`ver [[note:${N1}]] hoje`);
  });

  it('rótulo e seção do link antigo são preservados como rótulo', () => {
    expect(convertLegacyWikilinks('[[Reunião com pastor|a reunião]]', byTitle)).toBe(`[[note:${N1}|a reunião]]`);
  });

  it('referência bíblica sem prefixo ganha bible:', () => {
    expect(convertLegacyWikilinks('[[Jo 3:16]] e [[Ap 12]]', byTitle)).toBe('[[bible:Jo 3:16]] e [[bible:Ap 12]]');
  });

  it('nota com título igual a uma referência tem prioridade', () => {
    expect(convertLegacyWikilinks('[[Sl 23]]', (t) => (t === 'Sl 23' ? N1 : null))).toBe(`[[note:${N1}]]`);
  });

  it('título sem nota, links tipados, imagens e código ficam como estão', () => {
    const md = `[[Sem nota]] [[note:${N1}]] ![[media:${N1}]] \`[[Reunião com pastor]]\``;
    expect(convertLegacyWikilinks(md, byTitle)).toBe(md);
  });

  it('rodar de novo não muda nada (idempotente)', () => {
    const once = convertLegacyWikilinks('[[Reunião com pastor]] [[Jo 3:16]]', byTitle);
    expect(convertLegacyWikilinks(once, byTitle)).toBe(once);
  });
});
