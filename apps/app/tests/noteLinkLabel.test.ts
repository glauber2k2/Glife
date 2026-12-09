import { describe, expect, it } from 'vitest';

import { linkLabel } from '@/features/notes/editor/linkLabel';

const ID = 'aaaa0000-0000-4000-8000-000000000001';

describe('linkLabel', () => {
  it('título conhecido ou rótulo escrito à mão', () => {
    expect(linkLabel({ type: 'note', ref: ID }, { [`note:${ID}`]: 'Ata' })).toBe('Ata');
    expect(linkLabel({ type: 'note', ref: ID, label: 'apelido' }, {})).toBe('apelido');
  });

  it('enquanto o título não chegou mostra reticências, não "não encontrado"', () => {
    expect(linkLabel({ type: 'note', ref: ID }, {})).toBe('…');
  });

  it('item que o módulo diz não existir mostra "Item não encontrado"', () => {
    expect(linkLabel({ type: 'event', ref: ID }, { [`event:${ID}`]: null })).toBe('Item não encontrado');
  });

  it('Bíblia e [[Título]] mostram o que está escrito', () => {
    expect(linkLabel({ type: 'bible', ref: 'Mt 14:9' }, {})).toBe('Mt 14:9');
    expect(linkLabel({ type: 'note_title', ref: 'Antiga' }, {})).toBe('Antiga');
  });
});
