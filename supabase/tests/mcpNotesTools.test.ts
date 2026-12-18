import { describe, expect, it, vi } from 'vitest';

import { NOTES_MCP_TOOLS } from '../../packages/domain/src/notes/index.ts';
import { createNotesMcpTools, ilikePattern } from '../functions/mcp/notesTools.ts';
import { createMemoryNotesStore } from './notesMcpMemory.ts';

vi.mock('@glife/domain/notes', () => import('../../packages/domain/src/notes/index.ts'));
vi.mock('@glife/domain/core', () => import('../../packages/domain/src/core/index.ts'));

const USER = '00000000-0000-4000-8000-00000000000a';
const MISSING = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

function setup() {
  const store = createMemoryNotesStore(USER);
  return { store, tools: createNotesMcpTools(store, USER) };
}

type Row = Record<string, unknown> & { id: string };

describe('executores de notas do MCP', () => {
  it('existe um executor por ferramenta', () => {
    expect(Object.keys(setup().tools).sort()).toEqual(NOTES_MCP_TOOLS.map((t) => t.name).sort());
  });

  it('as definições aceitam e recusam o esperado', () => {
    const def = (n: string) => NOTES_MCP_TOOLS.find((t) => t.name === n)!.input;
    expect(def('notes_update').safeParse({ note: MISSING }).success).toBe(false);
    expect(def('notes_create').safeParse({ title: 'x', extra: 1 }).success).toBe(false);
    expect(def('note_folder_update').safeParse({ folder: MISSING, name: 'A' }).success).toBe(true);
    expect(NOTES_MCP_TOOLS.find((t) => t.name === 'notes_trash')!.destructive).toBe(true);
    expect(NOTES_MCP_TOOLS.find((t) => t.name === 'note_folder_trash')!.destructive).toBe(true);
  });

  it('cria, lê e altera nota sem user_id', async () => {
    const { tools } = setup();
    const n = (await tools.notes_create!({ title: 'Ideias', body_md: 'texto' })) as Row;
    expect(n).not.toHaveProperty('user_id');
    await tools.notes_update!({ note: n.id, pinned: true, body_md: 'novo' });
    const got = (await tools.notes_get!({ note: n.id })) as Row;
    expect(got).toMatchObject({ title: 'Ideias', body_md: 'novo', pinned: true });
  });

  it('busca sem acento nem maiúscula e sem o corpo inteiro', async () => {
    const { tools } = setup();
    await tools.notes_create!({ title: 'Café com Ana', body_md: 'x'.repeat(500) });
    await tools.notes_create!({ title: 'Outra', body_md: 'nada' });
    const out = (await tools.notes_search!({ query: 'cafe' })) as { notes: Row[] };
    expect(out.notes).toHaveLength(1);
    expect(out.notes[0]).toMatchObject({ title: 'Café com Ana' });
    expect(out.notes[0]).not.toHaveProperty('body_md');
    expect((out.notes[0]!.excerpt as string).length).toBe(160);
  });

  it('padrão ILIKE: letras com acento viram coringa e % _ \\ são escapados', () => {
    expect(ilikePattern('Café')).toBe('%__f_%');
    expect(ilikePattern('50%_a\\b')).toBe('%50\\%\\__\\\\b%');
  });

  it('busca não lê o texto de todas as notas', async () => {
    const { store, tools } = setup();
    for (let i = 0; i < 5; i++) await tools.notes_create!({ title: `n${i}`, body_md: 'corpo' });
    store.queries.length = 0;
    const out = (await tools.notes_search!({ limit: 2 })) as { notes: Row[] };
    expect(out.notes).toHaveLength(2);
    expect(out.notes[0]!.excerpt).toBe('corpo');
    expect(store.queries).toEqual(['heads', 'ids:2']);
    store.queries.length = 0;
    await tools.notes_search!({ query: 'n3' });
    expect(store.queries).toEqual(['match:%_3%']);
    store.queries.length = 0;
    await tools.note_folders_list!({});
    expect(store.queries).toEqual(['heads']);
  });

  it('excluir pasta leva junto as notas que estão na lixeira; restaurar não cai em pasta excluída', async () => {
    const { tools } = setup();
    const top = (await tools.note_folder_create!({ name: 'Top' })) as Row;
    const f = (await tools.note_folder_create!({ name: 'F', parent: top.id })) as Row;
    const n = (await tools.notes_create!({ title: 'na lixeira', folder: f.id })) as Row;
    await tools.notes_trash!({ note: n.id });
    await tools.note_folder_trash!({ folder: f.id });
    expect(((await tools.notes_restore!({ note: n.id })) as Row).folder_id).toBe(top.id);

    const g = (await tools.note_folder_create!({ name: 'G' })) as Row;
    const m = (await tools.notes_create!({ title: 'órfã', folder: g.id })) as Row;
    await tools.notes_trash!({ note: m.id });
    await tools.note_folder_trash!({ folder: g.id });
    await tools.note_folder_create!({ name: 'outra' });
    expect(((await tools.notes_restore!({ note: m.id })) as Row).folder_id).toBeNull();
  });

  it('nota em pasta inexistente: not_found', async () => {
    const { tools } = setup();
    await expect(tools.notes_create!({ title: 'x', folder: MISSING })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('lixeira e restaurar', async () => {
    const { tools } = setup();
    const n = (await tools.notes_create!({ title: 'Some' })) as Row;
    expect(await tools.notes_trash!({ note: n.id })).toEqual({ ok: true });
    expect(((await tools.notes_search!({})) as { notes: Row[] }).notes).toEqual([]);
    await expect(tools.notes_get!({ note: n.id })).rejects.toMatchObject({ code: 'not_found' });
    expect(((await tools.notes_restore!({ note: n.id })) as Row).deleted_at).toBeNull();
    await expect(tools.notes_restore!({ note: MISSING })).rejects.toMatchObject({ code: 'not_found' });
  });

  it('pastas: criar, renomear, mover sem ciclo, contar notas', async () => {
    const { tools } = setup();
    const a = (await tools.note_folder_create!({ name: 'Trabalho' })) as Row;
    const b = (await tools.note_folder_create!({ name: 'Projetos', parent: a.id })) as Row;
    await tools.notes_create!({ title: 'n', folder: b.id });
    expect(((await tools.note_folder_update!({ folder: a.id, name: 'Emprego' })) as Row).name).toBe('Emprego');
    await expect(tools.note_folder_update!({ folder: a.id, parent: b.id })).rejects.toMatchObject({ code: 'validation' });
    const list = (await tools.note_folders_list!({})) as { folders: Row[] };
    expect(list.folders.find((f) => f.id === b.id)).toMatchObject({ parent_id: a.id, notes: 1 });
  });

  it('excluir pasta: subpastas e notas sobem para a pasta de cima', async () => {
    const { tools } = setup();
    const top = (await tools.note_folder_create!({ name: 'Top' })) as Row;
    const mid = (await tools.note_folder_create!({ name: 'Meio', parent: top.id })) as Row;
    const sub = (await tools.note_folder_create!({ name: 'Sub', parent: mid.id })) as Row;
    const n = (await tools.notes_create!({ title: 'dentro', folder: mid.id })) as Row;
    expect(await tools.note_folder_trash!({ folder: mid.id })).toEqual({ ok: true });
    const list = (await tools.note_folders_list!({})) as { folders: Row[] };
    expect(list.folders.map((f) => f.id)).not.toContain(mid.id);
    expect(list.folders.find((f) => f.id === sub.id)!.parent_id).toBe(top.id);
    expect(((await tools.notes_get!({ note: n.id })) as Row).folder_id).toBe(top.id);
  });
});
