// Sugestões do `[[` no editor de notas: a Bíblia pela referência digitada e, depois, itens de cada módulo (notas,
// eventos, lançamentos…) intercalados, para nenhum módulo esconder os outros. Puro.
import { formatRef, parseBibleRef } from '@glife/domain/bible';
import type { EntityType } from '@glife/domain/core';

export interface LinkSuggestion {
  type: EntityType;
  /** uuid, ou a referência curta da Bíblia ("Mt 14:9") */
  ref: string;
  title: string;
  /** tipo do item como a tela mostra: "Nota", "Evento", "Bíblia" */
  kind: string;
}

export const foldText = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Itens cujo título contém a consulta (sem acento nem maiúscula); consulta vazia devolve os primeiros. */
export function matchByTitle<T>(items: readonly T[], query: string, title: (item: T) => string, limit: number): T[] {
  const q = foldText(query);
  const out: T[] = [];
  for (const item of items) {
    if (out.length >= limit) break;
    if (!q || foldText(title(item)).includes(q)) out.push(item);
  }
  return out;
}

export function bibleSuggestion(query: string): LinkSuggestion | null {
  const ref = parseBibleRef(query.replace(/^bible:/i, '').trim());
  return ref ? { type: 'bible', ref: formatRef(ref), title: formatRef(ref, 'name'), kind: 'Bíblia' } : null;
}

/** Bíblia primeiro; depois um item de cada grupo por vez, na ordem dos grupos, até o limite. */
export function mergeSuggestions(bible: LinkSuggestion | null, groups: readonly (readonly LinkSuggestion[])[], limit: number): LinkSuggestion[] {
  const out: LinkSuggestion[] = bible ? [bible] : [];
  for (let i = 0; out.length < limit && groups.some((g) => i < g.length); i++) {
    for (const g of groups) if (i < g.length && out.length < limit) out.push(g[i]!);
  }
  return out;
}
