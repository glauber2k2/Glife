// Conversão única dos links antigos das notas (`[[Título]]` → `[[note:<uuid>]]`, `[[Jo 3:16]]` → `[[bible:Jo 3:16]]`).
// Lê todas as notas para montar título → id, relê as que mudam e converte o corpo atual (uma edição feita durante a
// leitura não se perde), gravando numa transação (tudo ou nada). Idempotente: pode rodar de novo.
import { convertLegacyWikilinks } from '@glife/domain/links';
import type { Note, NotesRepository } from '@glife/domain/notes';

const PAGE = 200;

export interface LegacyLinkMigration {
  /** Notas lidas: 0 = o aparelho ainda não tem notas (ex.: antes do primeiro sync), então não marque como feito. */
  scanned: number;
  changed: number;
}

export async function migrateLegacyLinks(notes: NotesRepository, pageSize = PAGE): Promise<LegacyLinkMigration> {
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

  const candidates = all.filter((n) => convertLegacyWikilinks(n.body_md, idOf) !== n.body_md).map((n) => n.id);
  const changes: { id: string; patch: { body_md: string } }[] = [];
  for (const id of candidates) {
    const current = await notes.get(id);
    if (!current) continue;
    const body = convertLegacyWikilinks(current.body_md, idOf);
    if (body !== current.body_md) changes.push({ id, patch: { body_md: body } });
  }
  if (changes.length) await notes.updateMany(changes);
  return { scanned: all.length, changed: changes.length };
}
