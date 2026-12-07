import { describe, expect, it } from 'vitest';

import { createLocalAi } from '@/features/ai/data/localAi';
import { aiTables } from '@/features/ai/data/syncedSchema';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

describe('dados da Glife IA no banco local', () => {
  it('conversa salva e reaberta mantém a ordem, a voz e os cartões', async () => {
    const db = await createSqliteLocalDb(aiTables);
    const ai = createLocalAi(db, 'u1', () => new Date('2026-12-07T12:00:00Z'));
    const id = await ai.conversations.append({
      conversationId: 'c1',
      title: 'Lembrete do café',
      icon: 'alarm',
      preview: 'Pronto',
      messages: [
        { role: 'user', parts: [{ type: 'text', text: 'café amanhã' }], voice: true, cards: [] },
        { role: 'assistant', parts: [{ type: 'text', text: 'Pronto' }], voice: false, cards: [{ kind: 'action', module: 'alarm', title: 'Café', meta: 'amanhã', undone: 'Lembrete desfeito' }] },
      ],
    });
    expect(id).toBe('c1');
    const rows = await ai.conversations.messages('c1');
    expect(rows.map((r) => [r.seq, r.role, r.voice])).toEqual([[1, 'user', true], [2, 'assistant', false]]);
    expect((await ai.conversations.list()).map((c) => c.icon)).toEqual(['alarm']);
  });

  it('ajustes: começam no padrão e a memória desligada continua desligada', async () => {
    const db = await createSqliteLocalDb(aiTables);
    const ai = createLocalAi(db, 'u1');
    expect((await ai.preferences.get()).memoryEnabled).toBe(true);
    await ai.preferences.update({ memoryEnabled: false, style: 'direct' });
    expect(await ai.preferences.get()).toMatchObject({ memoryEnabled: false, style: 'direct' });
  });
});
