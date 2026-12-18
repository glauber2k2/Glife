// Executores das ferramentas de notas e pastas no MCP: regras do domínio (`newNote`, `applyNotePatch`, ciclo de pastas)
// sobre um RowStore (PostgREST com o token do usuário na função; memória nos testes). Entrada já validada pelo handler.
// Sem transação no PostgREST: cada gravação é de uma linha; excluir pasta grava filhos → notas → pasta, então repetir
// depois de uma falha no meio termina o serviço sem duplicar nada.
import { RepositoryError, aliveRow, restore, softDelete, stampUpdate, type RowStore } from '@glife/domain/core';
import { FOLDER_CYCLE_MESSAGE, applyNotePatch, folderNameSchema, newNote, newNoteFolder, wouldCreateFolderCycle, type Note, type NoteFolder, type NotesRows } from '@glife/domain/notes';

import type { McpExecutor } from './tools.ts';

const EXCERPT = 160;
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const publicRow = <T extends { user_id: string }>({ user_id: _owner, ...rest }: T) => rest;

export function createNotesMcpTools(db: RowStore<NotesRows>, userId: string, clock?: () => Date): Record<string, McpExecutor> {
  const noteById = (id: string): Promise<Note> => aliveRow<NotesRows, 'notes'>(db, 'notes', id);
  const folderById = (id: string): Promise<NoteFolder> => aliveRow<NotesRows, 'note_folders'>(db, 'note_folders', id);
  const aliveFolder = async (id: string | null | undefined) => {
    if (id) await folderById(id);
  };

  return {
    async notes_search(input) {
      const { query, folder, pinned, limit } = input as { query?: string; folder?: string | null; pinned?: boolean; limit: number };
      const q = query ? fold(query) : '';
      const notes = (await db.listAlive('notes'))
        .filter((n) => folder === undefined || n.folder_id === folder)
        .filter((n) => pinned === undefined || n.pinned === pinned)
        .filter((n) => !q || fold(n.title).includes(q) || fold(n.body_md).includes(q))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id))
        .slice(0, limit)
        .map((n) => ({ id: n.id, title: n.title, folder_id: n.folder_id, pinned: n.pinned, updated_at: n.updated_at, excerpt: n.body_md.slice(0, EXCERPT) }));
      return { notes };
    },
    async notes_get(input) {
      return publicRow(await noteById((input as { note: string }).note));
    },
    async notes_create(input) {
      const { title, body_md, folder, pinned } = input as { title: string; body_md?: string; folder?: string | null; pinned?: boolean };
      await aliveFolder(folder);
      const note = newNote({ title, body_md, folder_id: folder ?? null, pinned }, userId, clock);
      await db.put('notes', note);
      return publicRow(note);
    },
    async notes_update(input) {
      const { note, title, body_md, folder, pinned } = input as { note: string; title?: string; body_md?: string; folder?: string | null; pinned?: boolean };
      const current = await noteById(note);
      await aliveFolder(folder);
      const next = applyNotePatch(current, { title, body_md, folder_id: folder, pinned }, clock);
      await db.put('notes', next);
      return publicRow(next);
    },
    async notes_trash(input) {
      await db.put('notes', softDelete(await noteById((input as { note: string }).note), clock));
      return { ok: true };
    },
    async notes_restore(input) {
      const row = await db.get('notes', (input as { note: string }).note);
      if (!row) throw new RepositoryError('not_found');
      const next: Note = restore(row, clock);
      await db.put('notes', next);
      return publicRow(next);
    },
    async note_folders_list() {
      const [folders, notes] = await Promise.all([db.listAlive('note_folders'), db.listAlive('notes')]);
      const count = new Map<string, number>();
      for (const n of notes) if (n.folder_id) count.set(n.folder_id, (count.get(n.folder_id) ?? 0) + 1);
      return {
        folders: folders
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }))
          .map((f) => ({ id: f.id, name: f.name, parent_id: f.parent_id, notes: count.get(f.id) ?? 0 })),
      };
    },
    async note_folder_create(input) {
      const { name, parent } = input as { name: string; parent?: string | null };
      await aliveFolder(parent);
      const folder = newNoteFolder({ name, parent_id: parent ?? null }, userId, clock);
      await db.put('note_folders', folder);
      return publicRow(folder);
    },
    async note_folder_update(input) {
      const { folder, name, parent } = input as { folder: string; name?: string; parent?: string | null };
      const current = await folderById(folder);
      const patch: Partial<NoteFolder> = {};
      if (name !== undefined) patch.name = folderNameSchema.parse(name);
      if (parent !== undefined) {
        await aliveFolder(parent);
        const all = new Map<string, string | null>((await db.listAlive('note_folders')).map((f: NoteFolder) => [f.id, f.parent_id]));
        if (wouldCreateFolderCycle(folder, parent, (id) => all.get(id) ?? null)) throw new RepositoryError('validation', { cause: new RangeError(FOLDER_CYCLE_MESSAGE) });
        patch.parent_id = parent;
      }
      const next = stampUpdate(current, patch, clock);
      await db.put('note_folders', next);
      return publicRow(next);
    },
    async note_folder_trash(input) {
      const f = await folderById((input as { folder: string }).folder);
      for (const c of (await db.listAliveBy('note_folders', 'parent_id', f.id)) as NoteFolder[]) await db.put('note_folders', stampUpdate(c, { parent_id: f.parent_id }, clock));
      for (const n of (await db.listAliveBy('notes', 'folder_id', f.id)) as Note[]) await db.put('notes', stampUpdate(n, { folder_id: f.parent_id }, clock));
      await db.put('note_folders', softDelete(f, clock));
      return { ok: true };
    },
  };
}
