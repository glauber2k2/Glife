import { describe, expect, it } from 'vitest';

import { canRedo } from '@/features/ai/data/redoPolicy';

describe('Refazer só com os apelidos de quando a ação foi feita', () => {
  const entry = (id: string) => ({ id }) as never;

  it('ação feita nesta sessão da conversa pode ser refeita', () => {
    expect(canRedo('a1', { call1: entry('a1') })).toBe(true);
  });

  it('ação de uma conversa reaberta (outro livro de apelidos) não pode: r1 agora aponta para outro item', () => {
    expect(canRedo('a1', {})).toBe(false);
    expect(canRedo('a1', { call9: entry('b2') })).toBe(false);
  });
});
