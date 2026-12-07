import type { UIMessage } from 'ai';
import { describe, expect, it } from 'vitest';

import { quickView, type QuickInput } from '../src/features/ai/components/quickReply';
import type { AiActionEntry } from '../src/features/ai/executor';

const user = (id: string, text: string): UIMessage => ({ id, role: 'user', parts: [{ type: 'text', text }] });
const bot = (id: string, parts: UIMessage['parts']): UIMessage => ({ id, role: 'assistant', parts });
const entry: AiActionEntry = { id: 'a1', conversation_id: 'c', tool: 'reminder_create', summary: 'Lembrete criado: café', touches: [], created_at: '', undone_at: null, input: null, display: null };

const base: QuickInput = { messages: [], from: 0, busy: false, pendingSummary: null, error: null, actions: {}, unmask: (t) => t.replace('[P1]', 'Bia') };

describe('balão de resposta da Glife IA', () => {
  it('antes de o pedido entrar na conversa, espera', () => {
    expect(quickView({ ...base, messages: [user('1', 'antigo'), bot('2', [{ type: 'text', text: 'ok' }])], from: 2, busy: true })).toEqual({ kind: 'waiting', text: '' });
  });

  it('mostra o texto que já chegou enquanto digita, com os dados reais repostos', () => {
    const messages = [user('1', 'oi'), bot('2', [{ type: 'text', text: 'Falei com [P1]' }])];
    expect(quickView({ ...base, messages, busy: true })).toEqual({ kind: 'waiting', text: 'Falei com Bia' });
  });

  it('pronto: só a resposta deste pedido, não a de antes', () => {
    const messages = [user('1', 'antes'), bot('2', [{ type: 'text', text: 'velha' }]), user('3', 'agora'), bot('4', [{ type: 'text', text: 'nova' }])];
    expect(quickView({ ...base, messages, from: 2 })).toEqual({ kind: 'reply', text: 'nova' });
  });

  it('pedido de confirmação vem antes de tudo', () => {
    expect(quickView({ ...base, messages: [user('1', 'apaga')], busy: true, pendingSummary: 'Mandar 3 notas para a lixeira' })).toEqual({
      kind: 'confirm',
      summary: 'Mandar 3 notas para a lixeira',
    });
  });

  it('ação feita aparece com o texto da resposta', () => {
    const tool = { type: 'tool-reminder_create', toolCallId: 't1', state: 'output-available', input: {}, output: {} } as unknown as UIMessage['parts'][number];
    const messages = [user('1', 'me lembra'), bot('2', [tool, { type: 'text', text: 'Feito!' }])];
    expect(quickView({ ...base, messages, actions: { t1: entry } })).toEqual({ kind: 'done', text: 'Feito!', entries: [entry] });
  });

  it('erro sem resposta vira erro; sem texto e sem ação, "Pronto."', () => {
    expect(quickView({ ...base, messages: [user('1', 'oi')], error: 'Sem conexão.' })).toEqual({ kind: 'error', message: 'Sem conexão.' });
    expect(quickView({ ...base, messages: [user('1', 'oi'), bot('2', [])] })).toEqual({ kind: 'reply', text: 'Pronto.' });
  });
});
