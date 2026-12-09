import type { PreviewLink } from '@glife/domain/links';

/** `tipo:ref` → título; `null` = o módulo respondeu que o item não existe; ausente = ainda carregando. */
export type LinkTitles = Record<string, string | null>;

const UUID_RE = /^[0-9a-f]{8}-/i;

/** Texto do chip de um link. */
export function linkLabel(link: PreviewLink, titles: LinkTitles): string {
  if (link.label) return link.label;
  const key = `${link.type}:${link.ref}`;
  const title = titles[key];
  if (title) return title;
  if (link.type === 'note_title' || link.type === 'bible') return link.ref;
  if (!UUID_RE.test(link.ref)) return link.ref;
  return key in titles ? 'Item não encontrado' : '…';
}
