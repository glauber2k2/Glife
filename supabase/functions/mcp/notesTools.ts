// Executores das ferramentas de notas e pastas no MCP: regras do domínio (`newNote`, `applyNotePatch`, ciclo de pastas)
// sobre um NotesMcpStore (PostgREST com o token do usuário na função; memória nos testes). Entrada já validada pelo handler.
// Leituras leves: busca e lista de pastas nunca puxam o texto de todas as notas (cada uma pode ter até 1 MB).
// Sem transação no PostgREST: cada gravação é de uma linha; excluir pasta grava filhos → notas → pasta, então repetir
// depois de uma falha no meio termina o serviço sem duplicar nada.
import { RepositoryError, aliveRow, restore, softDelete, stampUpdate, type RowStore } from '@glife/domain/core';
import { FOLDER_CYCLE_MESSAGE, applyNotePatch, folderNameSchema, newNote, newNoteFolder, wouldCreateFolderCycle, type Note, type NoteFolder, type NotesRows } from '@glife/domain/notes';

import type { McpExecutor } from './tools.ts';

const EXCERPT = 160;
const fold = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const publicRow = <T extends { user_id: string }>({ user_id: _owner, ...rest }: T) => rest;
const excerpt = (body: string) => Array.from(body).slice(0, EXCERPT).join('');

export interface NoteHead {
  id: string;
  title: string;
  folder_id: string | null;
  pinned: boolean;
  updated_at: string;
}

export interface NotesMcpStore extends RowStore<NotesRows> {
  /** Notas vivas sem o texto. */
  noteHeads(): Promise<NoteHead[]>;
  /** Notas vivas cujo título ou texto casa com o padrão ILIKE (ver `ilikePattern`). */
  notesMatching(pattern: string): Promise<Note[]>;
  /** Notas vivas pelos ids. */
  notesByIds(ids: readonly string[]): Promise<Note[]>;
  /** Todas as notas da pasta, inclusive as da lixeira. */
  notesInFolder(folderId: string): Promise<Note[]>;
}

/** Letras que podem vir com acento no português: viram `_` (um caractere qualquer) no ILIKE. */
const ACCENTABLE = new Set(['a', 'e', 'i', 'o', 'u', 'c', 'n']);

/**
 * Padrão ILIKE largo para a busca: sem diferenciar acento (letras acentuáveis viram `_`), com `%`, `_` e `\` do texto
 * escapados. O resultado é refinado depois com `fold` (o ILIKE só pré-filtra no banco).
 */
export function ilikePattern(query: string): string {
  let out = '';
  for (const ch of fold(query)) out += ACCENTABLE.has(ch) ? '_' : /[%_\\]/.test(ch) ? `\\${ch}` : ch;
  return `%${out}%`;
}

export function createNotesMcpTools(db: NotesMcpStore, userId: string, clock?: () => Date): Record<string, McpExecutor> {
  const noteById = (id: string): Promise<Note> => aliveRow<NotesRows, 'notes'>(db, 'notes', id);
  const folderById = (id: string): Promise<NoteFolder> => aliveRow<NotesRows, 'note_folders'>(db, 'note_folders', id);
  const aliveFolder = async (id: string | null | undefined) => {
    if (id) await folderById(id);
  };

  return {
    async notes_search(input) {
      const { query, folder, pinned, limit } = input as { query?: string; folder?: string | null; pinned?: boolean; limit: number };
      const q = query ? fold(query) : '';
      const pick = <T extends NoteHead>(list: T[]) =>
        list
          .filter((n) => folder === undefined || n.folder_id === folder)
          .filter((n) => pinned === undefined || n.pinned === pinned)
          .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || a.id.localeCompare(b.id))
          .slice(0, limit);
      const found = q
        ? pick((await db.notesMatching(ilikePattern(q))).filter((n) => fold(n.title).includes(q) || fold(n.body_md).includes(q)))
        : await (async () => {
            const heads = pick(await db.noteHeads());
            const bodies = new Map((await db.notesByIds(heads.map((h) => h.id))).map((n) => [n.id, n.body_md]));
            return heads.map((h) => ({ ...h, body_md: bodies.get(h.id) ?? '' }));
          })();
      const notes = found.map((n) => ({ id: n.id, title: n.title, folder_id: n.folder_id, pinned: n.pinned, updated_at: n.updated_at, excerpt: excerpt(n.body_md) }));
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
      // Pasta excluída enquanto a nota estava na lixeira: volta para a raiz (senão some da navegação).
      const folder = row.folder_id ? await db.get('note_folders', row.folder_id) : null;
      const next: Note = restore(folder && folder.deleted_at === null ? row : { ...row, folder_id: null }, clock);
      await db.put('notes', next);
      return publicRow(next);
    },
    async note_folders_list() {
      const [folders, notes] = await Promise.all([db.listAlive('note_folders'), db.noteHeads()]);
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
      for (const n of await db.notesInFolder(f.id)) await db.put('notes', stampUpdate(n, { folder_id: f.parent_id }, clock));
      await db.put('note_folders', softDelete(f, clock));
      return { ok: true };
    },
  };
}
