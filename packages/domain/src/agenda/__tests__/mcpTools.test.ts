import { z } from 'zod';
import { describe, expect, it } from 'vitest';

import { AGENDA_MCP_TOOLS } from '../index.ts';

const UUID = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
const tool = (name: string) => {
  const t = AGENDA_MCP_TOOLS.find((d) => d.name === name);
  if (!t) throw new Error(`sem ferramenta ${name}`);
  return t;
};

describe('ferramentas da agenda para o MCP', () => {
  it('tem exatamente as 11 ferramentas', () => {
    expect(AGENDA_MCP_TOOLS.map((t) => t.name).sort()).toEqual(
      [
        'agenda_list',
        'event_get',
        'event_create',
        'event_update',
        'event_trash',
        'reminder_get',
        'reminder_create',
        'reminder_update',
        'reminder_complete',
        'reminder_uncomplete',
        'reminder_trash',
      ].sort(),
    );
  });

  it('usa UUID, não apelido', () => {
    expect(tool('event_update').input.safeParse({ event: 'e1', title: 'x' }).success).toBe(false);
    expect(tool('event_update').input.safeParse({ event: UUID, title: 'x' }).success).toBe(true);
    expect(tool('reminder_get').input.safeParse({ reminder: UUID }).success).toBe(true);
    expect(tool('reminder_get').input.safeParse({ reminder: 'r1' }).success).toBe(false);
  });

  it('alterar só com o id: pede o que muda', () => {
    const r = tool('event_update').input.safeParse({ event: UUID });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('Diga o que muda.');
  });

  it('listar no máximo 62 dias', () => {
    expect(tool('agenda_list').input.safeParse({ from: '2026-01-01', to: '2026-03-05' }).success).toBe(false);
    expect(tool('agenda_list').input.safeParse({ from: '2026-01-01', to: '2026-03-04' }).success).toBe(true);
  });

  it('todas viram JSON Schema', () => {
    for (const t of AGENDA_MCP_TOOLS) expect(() => z.toJSONSchema(t.input, { io: 'input' }), t.name).not.toThrow();
  });

  it('marca leitura e exclusão', () => {
    const names = (f: (t: (typeof AGENDA_MCP_TOOLS)[number]) => boolean) => AGENDA_MCP_TOOLS.filter(f).map((t) => t.name).sort();
    expect(names((t) => t.readOnly)).toEqual(['agenda_list', 'event_get', 'reminder_get']);
    expect(names((t) => t.destructive)).toEqual(['event_trash', 'reminder_trash']);
  });

  it('descrições falam em id, não em apelido', () => {
    for (const t of AGENDA_MCP_TOOLS) expect(t.description, t.name).not.toMatch(/apelido/i);
  });
});
