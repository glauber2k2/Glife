// Fontes do texto bíblico (só leitura): traduções embutidas no app e as importadas pelo usuário, que ficam só no
// aparelho. O leitor pede um capítulo por vez; quem implementa cuida de cache e plataforma.
import type { IndexedVerse, SearchScope } from './search.ts';

export interface Translation {
  id: string;
  /** sigla mostrada no seletor, ex.: "BLIVRE" */
  abbr: string;
  name: string;
  /** crédito exigido pela licença (null nas importadas) */
  credit: string | null;
  source: 'bundled' | 'imported' | 'online' | 'downloaded';
}

export interface BibleTextSource {
  translations(): Promise<Translation[]>;
  /** Versículos do capítulo (índice 0 = versículo 1); null se a tradução não tem esse capítulo. */
  chapter(translationId: string, book: string, chapter: number, signal?: AbortSignal): Promise<string[] | null>;
  /** Busca na fonte online; null indica que a tradução usa o índice local. Nunca baixar toda a Bíblia para pesquisar. */
  search?(translationId: string, query: string, options?: { scope?: SearchScope; signal?: AbortSignal }): Promise<IndexedVerse[] | null>;
}

export function combineSources(...sources: BibleTextSource[]): BibleTextSource {
  const owner = new Map<string, BibleTextSource>();
  return {
    async translations() {
      const lists = await Promise.all(sources.map((s) => s.translations().catch(() => [] as Translation[])));
      owner.clear();
      const out: Translation[] = [];
      lists.forEach((list, i) =>
        list.forEach((t) => {
          if (owner.has(t.id)) return;
          owner.set(t.id, sources[i]!);
          out.push(t);
        }),
      );
      return out;
    },
    async chapter(id, book, chapter, signal) {
      if (!owner.has(id)) await this.translations();
      return (await owner.get(id)?.chapter(id, book, chapter, signal)) ?? null;
    },
    async search(id, query, options) {
      if (!owner.has(id)) await this.translations();
      return (await owner.get(id)?.search?.(id, query, options)) ?? null;
    },
  };
}
