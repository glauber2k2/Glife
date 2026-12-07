import { describe, expect, it } from 'vitest';

import { createMemoryRowStore } from '../../testing/index.ts';
import {
  AI_MEMORY_TABLES,
  aiProfileSchema,
  createAiMemoryRepository,
  createAiPreferencesRepository,
  profileMessage,
  type AiMemoryRows,
  type AiProfile,
} from '../index.ts';

const USER = '00000000-0000-4000-8000-000000000001';
const setup = () => {
  const store = createMemoryRowStore<AiMemoryRows>(AI_MEMORY_TABLES, USER);
  let n = 0;
  const clock = () => new Date(Date.UTC(2026, 11, 7, 12, 0, n++));
  return { store, memory: createAiMemoryRepository(store, USER, clock), prefs: createAiPreferencesRepository(store, USER, clock) };
};

describe('memória do Glife', () => {
  it('guarda, lista do mais novo ao mais antigo e esquece', async () => {
    const { memory } = setup();
    const a = await memory.add('Recebe o salário no dia 10', 'chat');
    await memory.add('  Prefere lembretes às 9h  ', 'manual');
    expect((await memory.list()).map((m) => m.text)).toEqual(['Prefere lembretes às 9h', 'Recebe o salário no dia 10']);
    await memory.forget(a.id);
    expect((await memory.list()).map((m) => m.text)).toEqual(['Prefere lembretes às 9h']);
  });

  it('recusa texto vazio ou com mais de 200 letras', async () => {
    const { memory } = setup();
    await expect(memory.add('   ', 'chat')).rejects.toMatchObject({ code: 'validation' });
    await expect(memory.add('a'.repeat(201), 'chat')).rejects.toMatchObject({ code: 'validation' });
  });

  it('esquecer tudo devolve os ids e restaurar traz de volta', async () => {
    const { memory } = setup();
    await memory.add('Um', 'chat');
    await memory.add('Dois', 'chat');
    const ids = await memory.forgetAll();
    expect(ids).toHaveLength(2);
    expect(await memory.list()).toEqual([]);
    await memory.restore(ids);
    expect(await memory.list()).toHaveLength(2);
  });
});

describe('preferências do Glife', () => {
  it('sem linha, vale o padrão; gravar cria uma linha só, com id igual ao dono', async () => {
    const { store, prefs } = setup();
    expect(await prefs.get()).toEqual({ memoryEnabled: true, style: 'balanced', customStyle: '', context: '' });
    await prefs.update({ style: 'direct' });
    await prefs.update({ context: 'Sou cristão.' });
    expect(await prefs.get()).toEqual({ memoryEnabled: true, style: 'direct', customStyle: '', context: 'Sou cristão.' });
    const rows = await store.listAlive('ai_preferences');
    expect(rows.map((r) => r.id)).toEqual([USER]);
  });

  it('duas gravações ao mesmo tempo (sair da tela com os dois textos pendentes) não perdem nenhuma', async () => {
    const { prefs } = setup();
    await Promise.all([prefs.update({ customStyle: 'Em tópicos.' }), prefs.update({ context: 'Recebo no dia 10.' }), prefs.update({ style: 'custom' })]);
    expect(await prefs.get()).toEqual({ memoryEnabled: true, style: 'custom', customStyle: 'Em tópicos.', context: 'Recebo no dia 10.' });
  });

  it('recusa jeito desconhecido e textos longos', async () => {
    const { prefs } = setup();
    await expect(prefs.update({ style: 'rude' as never })).rejects.toMatchObject({ code: 'validation' });
    await expect(prefs.update({ customStyle: 'a'.repeat(401) })).rejects.toMatchObject({ code: 'validation' });
    await expect(prefs.update({ context: 'a'.repeat(601) })).rejects.toMatchObject({ code: 'validation' });
  });
});

describe('perfil enviado em cada pedido', () => {
  const profile = (over: Partial<AiProfile> = {}): AiProfile => ({ style: 'balanced', customStyle: '', context: '', memoryEnabled: true, memories: [], ...over });

  it('jeito Direto pede uma frase curta; Personalizado segue o texto', () => {
    expect(profileMessage(profile({ style: 'direct' }))).toContain('uma frase');
    expect(profileMessage(profile({ style: 'custom', customStyle: 'Responda em tópicos.' }))).toContain('Responda em tópicos.');
  });

  it('leva contexto e memórias; memória desligada não leva memórias e pede para não propor guardar', () => {
    const on = profileMessage(profile({ context: 'Recebo no dia 10.', memories: ['Gosta de café'] }))!;
    expect(on).toContain('Recebo no dia 10.');
    expect(on).toContain('Gosta de café');
    const off = profileMessage(profile({ memoryEnabled: false, memories: ['Gosta de café'] }))!;
    expect(off).not.toContain('Gosta de café');
    expect(off).toContain('não proponha');
  });

  it('o esquema recusa mais de 50 memórias e textos longos', () => {
    expect(aiProfileSchema.safeParse(profile({ memories: Array.from({ length: 51 }, () => 'x') })).success).toBe(false);
    expect(aiProfileSchema.safeParse(profile({ context: 'a'.repeat(601) })).success).toBe(false);
    expect(aiProfileSchema.safeParse(profile()).success).toBe(true);
  });
});
