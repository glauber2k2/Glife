// Álbuns: um nome e as fotos postas nele. Uma foto pode estar em vários; excluir o álbum nunca exclui a foto.
import { z } from 'zod';

import { createEntity, parseOrThrow, stampNew, type BaseEntity } from '../core/index.ts';
import { uuidV5 } from '../core/uuid.ts';
import { clipText, type MediaItem } from './model.ts';

export const ALBUM_NAME_MAX = 80;
/** Namespace fixo do UUID v5 de "esta foto neste álbum". Nunca mudar: mudaria os ids já gravados. */
export const ALBUM_ITEM_NAMESPACE = '5d0c1f3a-7b62-5e84-9c1d-2f6a8b3e4d70';

const nameSchema = z.string().min(1).max(ALBUM_NAME_MAX);
const albumFields = z.object({ name: nameSchema });

export type Album = BaseEntity & { name: string };
export type AlbumItem = BaseEntity & { album_id: string; media_id: string };

/** Nome pronto para gravar; vazio é recusado. */
export const albumName = (name: string): string => parseOrThrow(nameSchema, clipText(name, ALBUM_NAME_MAX));

export const newAlbum = (name: string, userId: string, clock?: () => Date): Album =>
  createEntity(albumFields, {}, { name: albumName(name) }, userId, clock);

/** Id fixo: dois aparelhos que põem a mesma foto no mesmo álbum gravam a mesma linha. */
export const newAlbumItem = (albumId: string, mediaId: string, userId: string, clock?: () => Date): AlbumItem => ({
  ...stampNew({ album_id: albumId, media_id: mediaId }, userId, clock),
  id: uuidV5(ALBUM_ITEM_NAMESPACE, `${albumId}|${mediaId}`),
});

export interface AlbumView {
  id: string;
  name: string;
  /** na ordem da galeria: da mais nova para a mais antiga */
  photos: MediaItem[];
}

/** Junta as três tabelas. `media` só com as vivas, já na ordem da galeria; o último álbum criado vem primeiro. */
export function albumViews(albums: Album[], items: AlbumItem[], media: MediaItem[]): AlbumView[] {
  const inside = new Map<string, Set<string>>();
  for (const i of items) inside.set(i.album_id, (inside.get(i.album_id) ?? new Set()).add(i.media_id));
  return [...albums]
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id))
    .map((a) => {
      const ids = inside.get(a.id);
      return { id: a.id, name: a.name, photos: ids ? media.filter((m) => ids.has(m.id)) : [] };
    });
}
