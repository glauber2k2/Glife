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

/** Mínimo de letras digitadas depois de `[[` (sem o prefixo "tipo:") para abrir sugestões. */
export const MIN_QUERY = 2;
/** Quantas sugestões o editor mostra: só as que mais combinam. */
export const MAX_SUGGESTIONS = 3;

export const canSuggest = (query: string) => foldText(query.replace(/^[a-z_]+:/, '')).length >= MIN_QUERY;

/** Quanto o título combina com a consulta: igual > começa com > uma palavra começa com > contém > todas as palavras. */
export function titleScore(title: string, query: string): number {
  const t = foldText(title);
  const q = foldText(query);
  if (!q) return 0;
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q))) return 60;
  if (t.includes(q)) return 40;
  return q.split(/\s+/).every((w) => t.includes(w)) ? 30 : 0;
}

/** As `limit` sugestões mais próximas: Bíblia (referência exata) primeiro, depois por pontuação e título mais curto. */
export function bestSuggestions(query: string, bible: LinkSuggestion | null, groups: readonly (readonly LinkSuggestion[])[], limit = MAX_SUGGESTIONS): LinkSuggestion[] {
  const all = mergeSuggestions(null, groups, Infinity);
  const ranked = all
    .map((item, order) => ({ item, order, score: titleScore(item.title, query) }))
    .sort((a, b) => b.score - a.score || a.item.title.length - b.item.title.length || a.order - b.order)
    .map((r) => r.item);
  return (bible ? [bible, ...ranked] : ranked).slice(0, limit);
}
