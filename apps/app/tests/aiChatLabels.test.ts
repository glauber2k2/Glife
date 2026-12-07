import { describe, expect, it } from 'vitest';

import { chatDateTag, chatStatus, conversationTime, greeting } from '@/features/ai/components/chatLabels';

describe('rótulos da conversa do Glife', () => {
  it('saudação pela hora: madrugada e noite "Boa noite!", manhã "Bom dia!", tarde "Boa tarde!"', () => {
    expect([3, 5, 11, 12, 17, 18, 23].map(greeting)).toEqual(['Boa noite!', 'Bom dia!', 'Bom dia!', 'Boa tarde!', 'Boa tarde!', 'Boa noite!', 'Boa noite!']);
  });

  it('frase de estado do cabeçalho, na ordem do protótipo', () => {
    const base = { listening: false, busy: false, happy: false, draft: false, hour: 9 };
    expect(chatStatus({ ...base, listening: true, busy: true })).toBe('Ouvindo');
    expect(chatStatus({ ...base, busy: true, happy: true })).toBe('Pensando');
    expect(chatStatus({ ...base, happy: true, draft: true })).toBe('Feito. Mais alguma coisa?');
    expect(chatStatus({ ...base, draft: true })).toBe('Lendo com você');
    expect(chatStatus(base)).toBe('Bom dia! Como posso ajudar?');
  });

  it('etiqueta de data: hoje, ontem ou o dia da semana com a data', () => {
    expect(chatDateTag('2026-12-07T14:32:00', '2026-12-07')).toBe('Hoje · 14:32');
    expect(chatDateTag('2026-12-06T21:47:00', '2026-12-07')).toBe('Ontem · 21:47');
    expect(chatDateTag('2026-12-05T09:05:00', '2026-12-07')).toBe('sáb, 05/12 · 09:05');
  });

  it('hora da conversa na lista: hoje e ontem com a hora, esta semana com o dia, antes com a data', () => {
    expect(conversationTime('2026-12-07T14:32:00', '2026-12-07')).toBe('14:32');
    expect(conversationTime('2026-12-06T21:47:00', '2026-12-07')).toBe('21:47');
    expect(conversationTime('2026-12-01T10:00:00', '2026-12-07')).toBe('ter');
    expect(conversationTime('2026-11-28T10:00:00', '2026-12-07')).toBe('28/11');
  });
});
