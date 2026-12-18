// NotesMcpStore em memória para os testes: RowStore de memória + as leituras próprias do MCP de notas.
// O ILIKE é imitado como no Postgres (sem diferenciar maiúscula; `_` = um caractere, `%` = qualquer trecho, `\` escapa).
import { NOTES_TABLES, type Note, type NotesRows } from '../../packages/domain/src/notes/index.ts';
import { createMemoryRowStore } from '../../packages/domain/src/testing/rowStoreMemory.ts';
import type { NotesMcpStore } from '../functions/mcp/notesTools.ts';

function ilike(pattern: string): RegExp {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!;
    if (c === '\\') re += (pattern[++i] ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    else if (c === '%') re += '.*';
    else if (c === '_') re += '.';
    else re += c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'is');
}

export function createMemoryNotesStore(userId: string): NotesMcpStore & { queries: string[] } {
  const rows = createMemoryRowStore<NotesRows>(NOTES_TABLES, userId);
  const ids = new Set<string>();
  const queries: string[] = [];
  const all = async () => (await Promise.all([...ids].map((id) => rows.get('notes', id)))).filter((n): n is Note => n !== null);
  const alive = async () => (await all()).filter((n) => n.deleted_at === null);
  return {
    ...rows,
    queries,
    async put(table, row) {
      if (table === 'notes') ids.add(row.id);
      await rows.put(table, row);
    },
    async noteHeads() {
      queries.push('heads');
      return (await alive()).map(({ id, title, folder_id, pinned, updated_at }) => ({ id, title, folder_id, pinned, updated_at }));
    },
    async notesMatching(pattern) {
      queries.push(`match:${pattern}`);
      const re = ilike(pattern);
      return (await alive()).filter((n) => re.test(n.title) || re.test(n.body_md));
    },
    async notesByIds(list) {
      queries.push(`ids:${list.length}`);
      return (await alive()).filter((n) => list.includes(n.id));
    },
    async notesInFolder(folderId) {
      return (await all()).filter((n) => n.folder_id === folderId);
    },
  };
}
