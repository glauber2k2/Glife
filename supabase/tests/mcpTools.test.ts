import { describe, expect, it, vi } from 'vitest';

import { AGENDA_TABLES, AGENDA_MCP_TOOLS, createAgendaRepository, type AgendaRows } from '../../packages/domain/src/agenda/index.ts';
import { createMemoryRowStore } from '../../packages/domain/src/testing/rowStoreMemory.ts';
import { createMcpTools } from '../functions/mcp/tools.ts';

vi.mock('@glife/domain/agenda', () => import('../../packages/domain/src/agenda/index.ts'));
vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));

const USER = '00000000-0000-4000-8000-00000000000a';
const MISSING = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

function setup() {
  const agenda = createAgendaRepository(createMemoryRowStore<AgendaRows>(AGENDA_TABLES, USER), USER);
  return { agenda, tools: createMcpTools(agenda) };
}

describe('executores do MCP', () => {
  it('existe um executor por ferramenta', () => {
    const { tools } = setup();
    expect(Object.keys(tools).sort()).toEqual(AGENDA_MCP_TOOLS.map((t) => t.name).sort());
  });

  it('criar evento sem fim usa a data de início e devolve a linha sem user_id', async () => {
    const { tools } = setup();
    const e = (await tools.event_create!({ title: 'Dentista', start_date: '2026-12-03', start_time: '14:00' })) as Record<string, unknown>;
    expect(e.end_date).toBe('2026-12-03');
    expect(e.title).toBe('Dentista');
    expect(e).not.toHaveProperty('user_id');
  });

  it('listar devolve UUID e texto real', async () => {
    const { tools } = setup();
    const e = (await tools.event_create!({ title: 'Ligar 11 99999-0000', start_date: '2026-12-03' })) as { id: string };
    const out = (await tools.agenda_list!({ from: '2026-12-01', to: '2026-12-05' })) as { items: Record<string, unknown>[] };
    expect(out.items).toEqual([expect.objectContaining({ kind: 'event', id: e.id, title: 'Ligar 11 99999-0000', date: '2026-12-03' })]);
  });

  it('concluir e reabrir lembrete', async () => {
    const { tools } = setup();
    const r = (await tools.reminder_create!({ title: 'Remédio', start_date: '2026-12-02', time: '08:00' })) as { id: string };
    expect(((await tools.reminder_complete!({ reminder: r.id, date: '2026-12-02' })) as { done_at: unknown }).done_at).not.toBeNull();
    expect(((await tools.reminder_uncomplete!({ reminder: r.id, date: '2026-12-02' })) as { done_at: unknown }).done_at).toBeNull();
  });

  it('alterar e ver pelo id', async () => {
    const { tools } = setup();
    const r = (await tools.reminder_create!({ title: 'Remédio', start_date: '2026-12-02', time: '08:00' })) as { id: string };
    await tools.reminder_update!({ reminder: r.id, time: '09:30' });
    expect(((await tools.reminder_get!({ reminder: r.id })) as { time: string }).time).toBe('09:30');
  });

  it('lixeira: some da lista e devolve ok', async () => {
    const { tools } = setup();
    const e = (await tools.event_create!({ title: 'Reunião', start_date: '2026-12-03' })) as { id: string };
    expect(await tools.event_trash!({ event: e.id })).toEqual({ ok: true });
    const out = (await tools.agenda_list!({ from: '2026-12-01', to: '2026-12-05' })) as { items: unknown[] };
    expect(out.items).toEqual([]);
  });

  it('id inexistente ou na lixeira: not_found', async () => {
    const { tools } = setup();
    await expect(tools.event_update!({ event: MISSING, title: 'x' })).rejects.toMatchObject({ code: 'not_found' });
    const e = (await tools.event_create!({ title: 'Reunião', start_date: '2026-12-03' })) as { id: string };
    await tools.event_trash!({ event: e.id });
    await expect(tools.event_update!({ event: e.id, title: 'x' })).rejects.toMatchObject({ code: 'not_found' });
    await expect(tools.reminder_complete!({ reminder: MISSING, date: '2026-12-02' })).rejects.toMatchObject({ code: 'not_found' });
  });
});
