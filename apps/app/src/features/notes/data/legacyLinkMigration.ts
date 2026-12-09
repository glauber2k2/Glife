// Conversão única dos links antigos das notas (`[[Título]]` → `[[note:<uuid>]]`, `[[Jo 3:16]]` → `[[bible:Jo 3:16]]`).
// Lê todas as notas, grava só as que mudaram, numa transação (tudo ou nada). Idempotente: pode rodar de novo.
import { convertLegacyWikilinks } from '@glife/domain/links';
import type { Note, NotesRepository } from '@glife/domain/notes';

const PAGE = 200;

/** Devolve quantas notas mudaram. */
export async function migrateLegacyLinks(notes: NotesRepository, pageSize = PAGE): Promise<number> {
  const all: Note[] = [];
  let cursor: string | null = null;
  do {
    const page = await notes.list({}, { limit: pageSize, cursor });
    all.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);

  // Mesmo critério de `findIdByTitle`: título aparado, sem diferenciar maiúsculas.
  const byTitle = new Map<string, string>();
  for (const n of all) {
    const key = n.title.trim().toLowerCase();
    if (key && !byTitle.has(key)) byTitle.set(key, n.id);
  }
  const idOf = (title: string) => byTitle.get(title.trim().toLowerCase()) ?? null;

  const changes = all
    .map((n) => ({ id: n.id, body: convertLegacyWikilinks(n.body_md, idOf), before: n.body_md }))
    .filter((c) => c.body !== c.before)
    .map((c) => ({ id: c.id, patch: { body_md: c.body } }));
  if (changes.length) await notes.updateMany(changes);
  return changes.length;
}
