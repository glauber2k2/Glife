import { describe, expect, it } from 'vitest';

import { BIBLE_COMMANDS, BIBLE_STUDY_INSTRUCTIONS, matchBibleCommands } from '../index.ts';

const names = (text: string) => matchBibleCommands(text).map((c) => c.name);

describe('comandos de estudo da Bíblia', () => {
  it('tem os oito comandos na ordem combinada', () => {
    expect(BIBLE_COMMANDS.map((c) => c.name)).toEqual(['explicar', 'resumir', 'contexto', 'cristo', 'aplicar', 'devocional', 'palavras', 'perguntas']);
  });

  it('"/" sozinho mostra os cinco primeiros', () => {
    expect(names('/')).toEqual(['explicar', 'resumir', 'contexto', 'cristo', 'aplicar']);
  });

  it('primeiro os que começam com o texto, depois os que o contêm, no máximo cinco', () => {
    const r = names('/c');
    expect(r.slice(0, 2)).toEqual(['contexto', 'cristo']);
    expect(r.length).toBeLessThanOrEqual(5);
    expect(new Set(r).size).toBe(r.length);
  });

  it('ignora maiúsculas e acentos e acha pela descrição', () => {
    expect(names('/RES')).toEqual(['resumir']);
    expect(names('/oracao')).toContain('devocional');
  });

  it('não mostra nada sem "/", sem correspondência ou com o comando já completo', () => {
    expect(names('')).toEqual([]);
    expect(names('explicar')).toEqual([]);
    expect(names('/xyz')).toEqual([]);
    expect(names('/explicar Romanos 8')).toEqual([]);
  });

  it('as instruções de estudo trazem Cristo e todos os comandos', () => {
    expect(BIBLE_STUDY_INSTRUCTIONS).toMatch(/Cristo/);
    for (const c of BIBLE_COMMANDS) expect(BIBLE_STUDY_INSTRUCTIONS).toContain(`/${c.name}`);
  });
});
