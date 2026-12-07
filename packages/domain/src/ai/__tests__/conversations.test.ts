import { describe, expect, it } from 'vitest';

import { createMemoryRowStore } from '../../testing/index.ts';
import {
  AI_CONVERSATION_TABLES,
  conversationTitle,
  createAiConversationsRepository,
  groupConversations,
  searchConversations,
  type AiConversation,
  type AiConversationRows,
} from '../index.ts';

const USER = '00000000-0000-4000-8000-000000000001';

const conv = (id: string, at: string, title = 'Conversa', preview = ''): AiConversation => ({
  id,
  user_id: USER,
  title,
  icon: 'chat',
  preview,
  last_message_at: at,
  created_at: at,
  updated_at: at,
  deleted_at: null,
});

// datas locais = as primeiras 10 letras (o app passa o fuso do aparelho)
const dateOf = (iso: string) => iso.slice(0, 10);

describe('agrupamento das conversas antigas', () => {
  it('separa em Hoje, Ontem, Esta semana e mês', () => {
    const list = [
      conv('a', '2026-12-07T14:32:00.000Z'),
      conv('b', '2026-12-06T21:47:00.000Z'),
      conv('c', '2026-12-02T10:00:00.000Z'),
      conv('d', '2026-11-15T10:00:00.000Z'),
      conv('e', '2025-11-15T10:00:00.000Z'),
    ];
    const groups = groupConversations(list, '2026-12-07', dateOf);
    expect(groups.map((g) => [g.label, g.items.map((c) => c.id)])).toEqual([
      ['Hoje', ['a']],
      ['Ontem', ['b']],
      ['Esta semana', ['c']],
      ['Novembro', ['d']],
      ['Novembro de 2025', ['e']],
    ]);
  });

  it('busca sem acento e sem diferença de maiúsculas, no título e na prévia', () => {
    const list = [conv('a', '2026-12-07T10:00:00.000Z', 'Gastos', 'Você gastou com MERCADO'), conv('b', '2026-12-07T10:00:00.000Z', 'Água')];
    expect(searchConversations(list, 'mercado').map((c) => c.id)).toEqual(['a']);
    expect(searchConversations(list, 'agua').map((c) => c.id)).toEqual(['b']);
    expect(searchConversations(list, '  ')).toHaveLength(2);
  });
});

describe('título da conversa', () => {
  it('é a primeira pergunta, numa linha, cortada na palavra até 60 letras', () => {
    expect(conversationTitle('Me lembra de pagar a fatura\n amanhã')).toBe('Me lembra de pagar a fatura amanhã');
    const long = conversationTitle('Quanto eu gastei com mercado, farmácia, padaria e transporte durante todo o mês de dezembro?');
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('…')).toBe(true);
    expect(long).not.toMatch(/\s…$/);
    expect(conversationTitle('   ')).toBe('Conversa com o Glife');
  });
});

describe('repositório de conversas', () => {
  const setup = () => {
    const store = createMemoryRowStore<AiConversationRows>(AI_CONVERSATION_TABLES, USER);
    let n = 0;
    const clock = () => new Date(Date.UTC(2026, 11, 7, 12, 0, n++));
    return { store, repo: createAiConversationsRepository(store, USER, clock) };
  };
  const msg = (role: 'user' | 'assistant', text: string) => ({ role, parts: [{ type: 'text', text }], voice: false, cards: [] });

  it('cria a conversa na primeira gravação e numera as mensagens', async () => {
    const { repo } = setup();
    const id = await repo.append({ conversationId: null, title: 'Lembrete', icon: 'alarm', preview: 'Pronto!', messages: [msg('user', 'oi'), msg('assistant', 'Pronto!')] });
    const list = await repo.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id, title: 'Lembrete', icon: 'alarm', preview: 'Pronto!' });
    const msgs = await repo.messages(id);
    expect(msgs.map((m) => [m.seq, m.role])).toEqual([
      [1, 'user'],
      [2, 'assistant'],
    ]);
    expect(JSON.parse(msgs[0]!.parts)).toEqual([{ type: 'text', text: 'oi' }]);

    await repo.append({ conversationId: id, preview: 'Mais uma', messages: [msg('user', 'e agora?')] });
    expect((await repo.messages(id)).map((m) => m.seq)).toEqual([1, 2, 3]);
    expect((await repo.list())[0]!.preview).toBe('Mais uma');
  });

  it('é tudo ou nada: uma falha não deixa conversa sem mensagem', async () => {
    const { store, repo } = setup();
    store.failNextPut();
    await expect(repo.append({ conversationId: null, title: 'x', icon: 'chat', preview: '', messages: [msg('user', 'oi')] })).rejects.toThrow();
    expect(await repo.list()).toHaveLength(0);
  });

  it('lista da mais recente para a mais antiga e apaga com exclusão lógica', async () => {
    const { repo } = setup();
    const a = await repo.append({ conversationId: null, title: 'A', icon: 'chat', preview: '', messages: [msg('user', 'a')] });
    const b = await repo.append({ conversationId: null, title: 'B', icon: 'chat', preview: '', messages: [msg('user', 'b')] });
    expect((await repo.list()).map((c) => c.id)).toEqual([b, a]);
    await repo.remove(b);
    expect((await repo.list()).map((c) => c.id)).toEqual([a]);
    expect(await repo.messages(b)).toEqual([]);
  });

  it('ler, gravar e apagar uma conversa só lê as mensagens dela (não todo o histórico)', async () => {
    const { store, repo } = setup();
    const a = await repo.append({ conversationId: null, title: 'A', icon: 'chat', preview: 'a', messages: [msg('user', 'a')] });
    const listAlive = store.listAlive;
    const guarded = { ...store, listAlive: async (t: never) => { if (t === 'ai_messages') throw new Error('leu tudo'); return listAlive(t); }, transaction: <T,>(fn: (tx: never) => Promise<T>) => store.transaction((tx) => fn({ ...tx, listAlive: async (t: never) => { if (t === 'ai_messages') throw new Error('leu tudo'); return tx.listAlive(t); } } as never)) };
    const strict = createAiConversationsRepository(guarded as never, USER);
    await strict.append({ conversationId: a, preview: 'b', messages: [msg('assistant', 'b')] });
    expect((await strict.messages(a)).map((m) => m.seq)).toEqual([1, 2]);
    await strict.remove(a);
    expect(await repo.messages(a)).toEqual([]);
  });
});
