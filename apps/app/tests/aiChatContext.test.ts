import { describe, expect, it } from 'vitest';

import { chatCommands, contextChipLabel, pendingContextAttachments } from '../src/features/ai/components/chatContext';

const passage = { label: 'Romanos 8:28', detail: 'BLIVRE', topic: 'bible' as const, attachments: [{ name: 'Romanos 8:28 (BLIVRE).txt', text: '28. E sabemos…' }] };
const whole = { label: 'Bíblia toda', topic: 'bible' as const, attachments: [] };

describe('contexto da conversa do Glife', () => {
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
  it('sugere comandos "/" só quando a conversa é da Bíblia', () => {
    expect(chatCommands(null, '/')).toEqual([]);
    expect(chatCommands(passage, '/').map((c) => c.name)).toHaveLength(5);
    expect(chatCommands(whole, '/de').map((c) => c.name)).toContain('devocional');
    expect(chatCommands(passage, 'oi')).toEqual([]);
  });
});
