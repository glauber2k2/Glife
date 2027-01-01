// Lista do cofre aberto: busca e ordem, só em memória.
import type { ItemContent } from './model.ts';

export interface Listed {
  id: string;
  /** null: não deu para abrir */
  content: ItemContent | null;
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const order = (a: Listed, b: Listed) => {
  if (!a.content || !b.content) return Number(!a.content) - Number(!b.content);
  const favorite = Number(b.content.favorite) - Number(a.content.favorite);
  if (favorite) return favorite;
  const [x, y] = [fold(a.content.name), fold(b.content.name)];
  return x < y ? -1 : x > y ? 1 : a.id < b.id ? -1 : 1;
};

/** Todas as palavras digitadas têm que aparecer no nome, no usuário ou no site. Senha e nota ficam fora da busca. */
export function searchItems<T extends Listed>(items: readonly T[], text: string): T[] {
  const words = fold(text).split(/\s+/).filter(Boolean);
  const found = words.length
    ? items.filter(({ content }) => {
        if (!content) return false;
        const where = fold([content.name, content.username, ...content.sites].join('\n'));
        return words.every((w) => where.includes(w));
      })
    : [...items];
  return found.sort(order);
}
