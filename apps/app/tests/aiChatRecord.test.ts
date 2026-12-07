import { AI_MESSAGE_CARDS_MAX, AI_MESSAGE_PARTS_MAX, parseDisplays, type AiDisplay } from '@glife/domain/ai';
import type { UIMessage } from 'ai';
import { describe, expect, it } from 'vitest';

import { chatRecord, type ChatRecordInput } from '@/features/ai/data/chatRecord';

const user = (id: string, text: string): UIMessage => ({ id, role: 'user', parts: [{ type: 'text', text }] });
const bot = (id: string, parts: UIMessage['parts']): UIMessage => ({ id, role: 'assistant', parts });
const toolDone = (callId: string) => ({ type: 'tool-reminder_create', toolCallId: callId, state: 'output-available', input: {}, output: {} }) as unknown as UIMessage['parts'][number];
const toolWaiting = (callId: string) => ({ type: 'tool-reminder_create', toolCallId: callId, state: 'input-available', input: {} }) as unknown as UIMessage['parts'][number];

const card: AiDisplay = { kind: 'action', module: 'alarm', title: 'Comprar café', meta: 'sáb, 05/12 · 09:00', undone: 'Lembrete desfeito', action: 'a1' };

const base: ChatRecordInput = {
  messages: [],
  saved: new Set(),
  isNew: true,
  unmask: (t) => t.replace('[P1]', 'Bia'),
  cardOf: (callId) => (callId === 'c1' ? card : null),
  voice: new Set(),
};

describe('registro da conversa do Glife', () => {
  it('conversa nova: título da 1ª pergunta, ícone do 1º cartão e prévia da última resposta', () => {
    const messages = [user('u1', 'Me lembra de comprar café amanhã às 9h'), bot('b1', [toolDone('c1'), { type: 'text', text: 'Pronto, lembrete criado.' }])];
    const r = chatRecord({ ...base, messages })!;
    expect(r.title).toBe('Me lembra de comprar café amanhã às 9h');
    expect(r.icon).toBe('alarm');
    expect(r.preview).toBe('Pronto, lembrete criado.');
    expect(r.ids).toEqual(['u1', 'b1']);
    expect(r.messages).toEqual([
      { role: 'user', parts: [{ type: 'text', text: 'Me lembra de comprar café amanhã às 9h' }], voice: false, cards: [] },
      { role: 'assistant', parts: [{ type: 'text', text: 'Pronto, lembrete criado.' }], voice: false, cards: [card] },
    ]);
  });

  it('sem cartão o ícone é o da conversa', () => {
    const r = chatRecord({ ...base, messages: [user('u1', 'oi'), bot('b1', [{ type: 'text', text: 'Oi!' }])] })!;
    expect(r.icon).toBe('chat');
  });

  it('só grava as mensagens novas; conversa que já existe não troca título nem ícone', () => {
    const messages = [user('u1', 'oi'), bot('b1', [{ type: 'text', text: 'Oi!' }]), user('u2', 'e amanhã?'), bot('b2', [{ type: 'text', text: 'Nada marcado.' }])];
    const r = chatRecord({ ...base, messages, saved: new Set(['u1', 'b1']), isNew: false })!;
    expect(r.ids).toEqual(['u2', 'b2']);
    expect(r.title).toBeUndefined();
    expect(r.icon).toBeUndefined();
    expect(r.messages.map((m) => m.parts)).toEqual([[{ type: 'text', text: 'e amanhã?' }], [{ type: 'text', text: 'Nada marcado.' }]]);
  });

  it('texto do Glife vai desmascarado e a pergunta por voz fica marcada', () => {
    const messages = [user('u1', 'liga pra Bia'), bot('b1', [{ type: 'text', text: 'Falei com [P1]' }])];
    const r = chatRecord({ ...base, messages, voice: new Set(['u1']) })!;
    expect(r.messages[0]!.voice).toBe(true);
    expect(r.messages[1]!.parts).toEqual([{ type: 'text', text: 'Falei com Bia' }]);
    expect(r.preview).toBe('Falei com Bia');
  });

  it('resposta ainda esperando ferramenta não é gravada', () => {
    const messages = [user('u1', 'oi'), bot('b1', [toolWaiting('c1')])];
    const r = chatRecord({ ...base, messages })!;
    expect(r.ids).toEqual(['u1']);
  });

  it('nada novo: nada a gravar', () => {
    expect(chatRecord({ ...base, messages: [user('u1', 'oi')], saved: new Set(['u1']) })).toBeNull();
  });
});

describe('perfil mandado em cada pedido', () => {
  const mem = (i: number) => ({ id: `m${i}`, user_id: 'u', text: `memória ${i}`, source: 'chat' as const, created_at: '', updated_at: '', deleted_at: null });

  it('leva jeito, contexto e até 50 memórias (as mais novas primeiro)', async () => {
    const { buildProfile } = await import('@/features/ai/data/profile');
    const p = buildProfile({ memoryEnabled: true, style: 'custom', customStyle: 'Fale como amigo', context: 'Moro em Curitiba' }, Array.from({ length: 60 }, (_, i) => mem(i)));
    expect(p).toMatchObject({ style: 'custom', customStyle: 'Fale como amigo', context: 'Moro em Curitiba', memoryEnabled: true });
    expect(p.memories).toHaveLength(50);
    expect(p.memories[0]).toBe('memória 0');
  });

  it('memória desligada não manda nenhuma memória', async () => {
    const { buildProfile } = await import('@/features/ai/data/profile');
    expect(buildProfile({ memoryEnabled: false, style: 'balanced', customStyle: '', context: '' }, [mem(1)]).memories).toEqual([]);
  });

  it('mensagem grande demais é cortada para caber (senão a conversa nunca mais grava) e os cartões voltam ao reabrir', () => {
    const long = 'Reunião '.repeat(40);
    const list: AiDisplay = { kind: 'list', rows: Array.from({ length: 20 }, (_, i) => ({ time: `${10 + (i % 9)}:00`, title: `${long}${i}`, module: 'calendar' as const })) };
    const calls = Array.from({ length: 12 }, (_, i) => `l${i}`);
    const huge = 'a'.repeat(AI_MESSAGE_PARTS_MAX + 500);
    const r = chatRecord({
      ...base,
      cardOf: (id) => (id.startsWith('l') ? list : null),
      messages: [user('u1', huge), bot('b1', [...calls.map(toolDone), { type: 'text', text: 'Sua agenda.' }])],
    })!;
    const [mine, theirs] = r.messages;
    expect(JSON.stringify(mine!.parts).length).toBeLessThanOrEqual(AI_MESSAGE_PARTS_MAX);
    expect(JSON.stringify(theirs!.cards).length).toBeLessThanOrEqual(AI_MESSAGE_CARDS_MAX);
    expect(theirs!.cards.length).toBeGreaterThan(0);
    expect(parseDisplays(JSON.stringify(theirs!.cards))).toHaveLength(theirs!.cards.length);
  });
});
