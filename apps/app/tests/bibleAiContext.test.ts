import { describe, expect, it } from 'vitest';

import { bibleAiContext } from '../src/features/bible/components/bibleAiContext';

const passage = { book: 'PSA', chapter: 23, translation: { abbr: 'TESTE', name: 'Texto de teste' }, texts: ['Primeiro.', 'Segundo.', '', 'Quarto.'] };

describe('contexto bíblico para pergunta explícita à IA', () => {
  it('preserva os números reais de uma seleção descontínua e captura o texto', () => {
    const input = { ...passage, texts: [...passage.texts], verses: [4, 1, 4] };
    const context = bibleAiContext(input)!;
    input.texts[0] = 'Alterado';
    expect(context.label).toBe('Salmos 23:1, 4');
    expect(context.attachments[0]?.name).toContain('TESTE');
    expect(context.attachments[0]?.text).toContain('1. Primeiro.\n4. Quarto.');
    expect(context.attachments[0]?.text).not.toContain('Segundo');
  });
  it('inclui capítulo, tradução e todos os versos disponíveis sem preencher lacunas', () => {
    const context = bibleAiContext({ ...passage, verses: [] })!;
    expect(context.label).toBe('Salmos 23');
    expect(context.attachments[0]?.text).toBe('Salmos 23 · TESTE — Texto de teste\n\n1. Primeiro.\n2. Segundo.\n4. Quarto.');
  });
  it('aplica os limites de anexo e expõe o aviso antes do envio', () => {
    const context = bibleAiContext({ ...passage, texts: ['x'.repeat(70000)], verses: [] })!;
    expect(context.attachments[0]?.text.length).toBe(60000);
    expect(context.notices).toHaveLength(1);
  });
  it.each([
    { book: '???' }, { chapter: 0 }, { chapter: 151 }, { texts: [] }, { verses: [3] }, { verses: [-1] },
  ])('recusa contexto ausente ou inválido: %j', (patch) => {
    expect(bibleAiContext({ ...passage, verses: [], ...patch })).toBeNull();
  });
});
