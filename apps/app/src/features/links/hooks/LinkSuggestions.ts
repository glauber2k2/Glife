// Sugestões do `[[` e títulos dos links de uma nota, a partir das fontes que cada módulo registra (registro aberto:
// links não conhece os módulos). Títulos ficam em cache por sessão da tela para o chip não piscar a cada tecla.
import { formatRef, parseBibleRef, parseOsis } from '@glife/domain/bible';
import { parseWikilinks } from '@glife/domain/links';
import { useEffect, useRef, useState } from 'react';

import { bestSuggestions, bibleSuggestion, canSuggest, type LinkSuggestion } from '../data/linkSuggestions';
import { useTargetSources } from './Targets';

/** Candidatos por módulo: mais do que o mostrado, para escolher os 3 que mais combinam entre todos. */
const PER_SOURCE = 10;
const SEARCH_DELAY = 120;

/** Sugestões para o texto digitado depois de `[[` (null: nenhuma consulta aberta). */
export function useLinkSuggestions(query: string | null, excludeNoteId?: string): LinkSuggestion[] {
  const sources = useTargetSources();
  const [list, setList] = useState<LinkSuggestion[]>([]);
  useEffect(() => {
    // Menos de 2 letras abre sugestões demais e sem sentido: espera mais texto.
    if (query === null || !canSuggest(query)) return;
    let active = true;
    // "event:reu" filtra só aquele tipo; sem prefixo, procura em todos.
    const typed = query.match(/^([a-z_]+):(.*)$/);
    const only = typed && sources.some((s) => s.type === typed[1]) ? typed[1] : null;
    const text = only ? typed![2]! : query;
    const timer = setTimeout(() => {
      const searchable = sources.filter((s) => s.search && (!only || s.type === only));
      void Promise.all(searchable.map(async (s) => {
        const hits = await s.search!(text, PER_SOURCE + 1).catch(() => []);
        return hits
          .filter((h) => !(s.type === 'note' && h.id === excludeNoteId))
          .slice(0, PER_SOURCE)
          .map((h): LinkSuggestion => ({ type: s.type, ref: h.id, title: h.title, kind: s.kindLabel ?? s.noun }));
      })).then((groups) => {
        const bible = !only || only === 'bible' ? bibleSuggestion(text) : null;
        if (active) setList(bestSuggestions(text, bible, groups));
      });
    }, SEARCH_DELAY);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, sources, excludeNoteId]);
  return query === null || !canSuggest(query) ? [] : list;
}

/** Título da Bíblia por extenso a partir do que está no link ("Mt 14:9" ou OSIS). */
function bibleTitle(ref: string): string | null {
  const parsed = parseOsis(ref) ?? parseBibleRef(ref);
  return parsed ? formatRef(parsed, 'name') : null;
}

/** `tipo:ref` → título de cada link da nota (o editor mostra o chip com ele); `null` = o item não existe. */
export function useLinkTitles(markdown: string): Record<string, string | null> {
  const sources = useTargetSources();
  const cache = useRef(new Map<string, string | null>());
  const [titles, setTitles] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let active = true;
    const wanted = new Map<string, { type: string; ref: string }>();
    for (const m of markdown.matchAll(/\[\[([a-z_]+):([^[\]|\n]+?)(?:\|[^[\]\n]*)?\]\]/g)) {
      wanted.set(`${m[1]}:${m[2]!.trim()}`, { type: m[1]!, ref: m[2]!.trim() });
    }
    // Formato antigo [[Jo 3:16]] também mostra o nome por extenso.
    for (const l of parseWikilinks(markdown)) if (l.titleFallback && l.target.type === 'bible') wanted.set(`bible:${l.titleFallback}`, { type: 'bible', ref: l.titleFallback });
    const missing = [...wanted].filter(([key]) => !cache.current.has(key));
    void Promise.all(missing.map(async ([key, { type, ref }]) => {
      const source = sources.find((s) => s.type === type);
      // Sem como perguntar ao módulo, não dá para dizer que não existe: fica sem título (o chip mostra reticências).
      if (type !== 'bible' && !source?.title) return;
      const title = type === 'bible' ? bibleTitle(ref) : await source!.title!(ref.toLowerCase()).catch(() => undefined);
      if (title !== undefined) cache.current.set(key, title ?? null);
    })).then(() => {
      if (!active) return;
      const next: Record<string, string | null> = {};
      for (const key of wanted.keys()) if (cache.current.has(key)) next[key] = cache.current.get(key)!;
      setTitles((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    });
    return () => {
      active = false;
    };
  }, [markdown, sources]);
  return titles;
}

/** Guarda um título já conhecido (ex.: o item escolhido na sugestão) para o chip aparecer na hora. */
export function rememberLinkTitle(titles: Record<string, string>, type: string, ref: string, title: string): Record<string, string> {
  return { ...titles, [`${type}:${ref}`]: title };
}
