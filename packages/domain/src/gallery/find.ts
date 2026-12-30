// Busca de fotos: legenda e nome dos álbuns em que a foto está.
import { matchesWords } from '../search/index.ts';
import type { AlbumView } from './albums.ts';
import type { MediaItem } from './model.ts';

/** Busca vazia devolve todas as fotos e nenhum álbum. */
export function findPhotos(media: MediaItem[], albums: AlbumView[], query: string): { photos: MediaItem[]; albums: AlbumView[] } {
  if (!query.trim()) return { photos: media, albums: [] };
  const names = new Map<string, string[]>();
  for (const a of albums) for (const p of a.photos) names.set(p.id, [...(names.get(p.id) ?? []), a.name]);
  return {
    photos: media.filter((m) => matchesWords([m.caption, ...(names.get(m.id) ?? [])].join(' '), query)),
    albums: albums.filter((a) => matchesWords(a.name, query)),
  };
}
