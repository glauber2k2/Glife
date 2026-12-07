import type { PGlite } from '@electric-sql/pglite';
import { beforeAll, describe, expect, it } from 'vitest';

import { USER_A, USER_B, asUser, createDatabase } from './harness';

let db: PGlite;
let conversationOfB: string;

beforeAll(async () => {
  db = await createDatabase();
  const r = await db.query<{ id: string }>(`insert into public.ai_conversations (user_id, title, icon, preview) values ($1, 'Gastos', 'wallet', 'R$ 10,00') returning id`, [USER_B]);
  conversationOfB = r.rows[0]!.id;
}, 60_000);

const asA = (sql: string, params: unknown[] = []) => asUser(db, USER_A, (tx) => tx.query(sql, params));

describe('Glife IA: conversas, memória e ajustes no banco', () => {
  it('A grava uma conversa com mensagens', async () => {
    const r = await asUser(db, USER_A, async (tx) => {
      const c = await tx.query<{ id: string }>(`insert into public.ai_conversations (title, icon, preview) values ('Lembrete', 'alarm', 'Pronto!') returning id`);
      const id = c.rows[0]!.id;
      await tx.query(`insert into public.ai_messages (conversation_id, seq, role, parts, voice, cards) values ($1, 1, 'user', '[]', true, '[]'), ($1, 2, 'assistant', '[]', false, '[]')`, [id]);
      return tx.query<{ n: number }>('select count(*) as n from public.ai_messages');
    });
    expect(Number(r.rows[0]!.n)).toBe(2);
  });

  it('A não põe mensagem na conversa de B nem a enxerga', async () => {
    await expect(asA(`insert into public.ai_messages (conversation_id, seq, role, parts) values ($1, 1, 'user', '[]')`, [conversationOfB])).rejects.toThrow();
    const r = await asUser(db, USER_A, (tx) => tx.query<{ n: number }>('select count(*) as n from public.ai_conversations where id = $1', [conversationOfB]));
    expect(Number(r.rows[0]!.n)).toBe(0);
  });

  it('ajustes: uma linha por usuário, com id igual ao dono', async () => {
    await expect(asA(`insert into public.ai_preferences (id, style) values ($1, 'direct')`, [USER_A])).resolves.toBeDefined();
    await expect(asA(`insert into public.ai_preferences (id, style) values (gen_random_uuid(), 'direct')`)).rejects.toThrow();
    await expect(
      asUser(db, USER_A, async (tx) => {
        await tx.query(`insert into public.ai_preferences (id) values ($1)`, [USER_A]);
        await tx.query(`update public.ai_preferences set style = 'rude'`);
      }),
    ).rejects.toThrow();
  });

  it('o banco recusa memória vazia ou longa, papel e ícone inválidos', async () => {
    await expect(asA(`insert into public.ai_memories (text, source) values ('  ', 'chat')`)).rejects.toThrow();
    await expect(asA(`insert into public.ai_memories (text, source) values (repeat('a', 201), 'chat')`)).rejects.toThrow();
    await expect(asA(`insert into public.ai_memories (text, source) values ('Recebe no dia 10', 'chat')`)).resolves.toBeDefined();
    await expect(asA(`insert into public.ai_conversations (title, icon, preview) values ('x', 'rocket', '')`)).rejects.toThrow();
  });
});
