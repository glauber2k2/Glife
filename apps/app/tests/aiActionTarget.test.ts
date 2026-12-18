import type { AiTouch } from '@glife/domain/ai';
import { describe, expect, it } from 'vitest';

import { actionTarget } from '../src/features/ai/components/actionTarget';
import type { AiActionEntry } from '../src/features/ai/executor';

const ID = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const entry = (touch: Partial<AiTouch> | null, undone_at: string | null = null): AiActionEntry => ({
  id: 'a1',
  conversation_id: 'c',
  tool: 't',
  summary: 's',
  touches: touch ? [{ entity: 'note', id: ID, kind: 'create', before: null, ...touch }] : [],
  created_at: '',
  undone_at,
  input: null,
  display: null,
});

describe('destino do cartão de ação da Glife IA', () => {
  it.each(['note', 'event', 'reminder'] as const)('criou ou alterou %s: abre o item', (entity) => {
    expect(actionTarget(entry({ entity, kind: 'create' }))).toEqual({ kind: 'item', type: entity, id: ID });
    expect(actionTarget(entry({ entity, kind: 'update' }))).toEqual({ kind: 'item', type: entity, id: ID });
  });

  it('nota na lixeira: abre a lixeira', () => {
    expect(actionTarget(entry({ entity: 'note', kind: 'trash' }))).toEqual({ kind: 'route', href: '/lixeira' });
  });

  it('memória: abre os ajustes da IA', () => {
    expect(actionTarget(entry({ entity: 'memory', kind: 'create' }))).toEqual({ kind: 'route', href: '/ia/ajustes' });
  });

  it('desfeito, sem registro, sem item ou lixeira da agenda: não abre nada', () => {
    expect(actionTarget(null)).toBeNull();
    expect(actionTarget(entry({ entity: 'note' }, '2026-12-18T10:00:00Z'))).toBeNull();
    expect(actionTarget(entry(null))).toBeNull();
    expect(actionTarget(entry({ entity: 'event', kind: 'trash' }))).toBeNull();
    expect(actionTarget(entry({ entity: 'folder', kind: 'create' }))).toBeNull();
  });
});
