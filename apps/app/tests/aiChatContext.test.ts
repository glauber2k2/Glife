import { describe, expect, it } from 'vitest';

import { contextChipLabel, contextSuggestions, pendingContextAttachments } from '../src/features/ai/components/chatContext';

const passage = { label: 'Romanos 8:28', detail: 'BLIVRE', topic: 'bible' as const, attachments: [{ name: 'Romanos 8:28 (BLIVRE).txt', text: '28. E sabemos…' }] };
const whole = { label: 'Bíblia toda', topic: 'bible' as const, attachments: [] };

describe('contexto da conversa do Glife', () => {
  it('sugestões mudam com o contexto: trecho, Bíblia toda ou nenhum', () => {
    expect(contextSuggestions(passage).map((s) => s.label)).toEqual(['Explique em palavras simples', 'Qual é o contexto?', 'Como aplicar hoje?', 'Onde mais a Bíblia fala disso?']);
    expect(contextSuggestions(whole)[0]!.label).toBe('O que é graça?');
    expect(contextSuggestions(null).length).toBeGreaterThan(0);
  });

  it('o chip diz o trecho e a tradução', () => {
    expect(contextChipLabel(passage)).toBe('Romanos 8:28 · BLIVRE');
    expect(contextChipLabel(whole)).toBe('Bíblia toda');
  });

  it('o trecho vai junto só uma vez por conversa', () => {
    expect(pendingContextAttachments(passage, [])).toHaveLength(1);
    const sent = [{ role: 'user', parts: [{ type: 'text', text: '[Anexo: Romanos 8:28 (BLIVRE).txt]\n28. E sabemos…' }] }];
    expect(pendingContextAttachments(passage, sent)).toHaveLength(0);
    expect(pendingContextAttachments(null, [])).toEqual([]);
  });
});
