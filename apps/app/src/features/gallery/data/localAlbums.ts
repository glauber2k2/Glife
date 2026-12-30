// Álbuns no banco do aparelho. Cada ação é uma transação só: entra tudo ou nada.
import { RepositoryError, guardRules, nowIso, type LocalDb, type LocalQueries } from '@glife/domain/core';
import { albumName, newAlbum, newAlbumItem, type Album, type AlbumItem, type GalleryRepository } from '@glife/domain/gallery';

type Albums = Pick<GalleryRepository, 'createAlbum' | 'renameAlbum' | 'addToAlbum' | 'removeFromAlbum' | 'trashAlbum' | 'restoreAlbum' | 'purgeAlbums'>;

const BASE = 'id, user_id, created_at, updated_at, deleted_at';

/** Só o que não foi excluído. */
export async function readAlbums(db: LocalQueries, userId: string): Promise<{ albums: Album[]; albumItems: AlbumItem[] }> {
  return {
    albums: await db.getAll<Album>(`SELECT ${BASE}, name FROM albums WHERE user_id = ? AND deleted_at IS NULL`, [userId]),
    albumItems: await db.getAll<AlbumItem>(`SELECT ${BASE}, album_id, media_id FROM album_items WHERE user_id = ? AND deleted_at IS NULL`, [userId]),
  };
}

export function createLocalAlbums(db: LocalDb, userId: string, clock: () => Date): Albums {
  const write = <T>(run: (tx: LocalQueries) => Promise<T>) => guardRules(() => db.writeTransaction(run));

  const put = async (tx: LocalQueries, albumId: string, mediaIds: string[]): Promise<string[]> => {
    const added: string[] = [];
    for (const mediaId of new Set(mediaIds)) {
      if (!(await tx.getOptional('SELECT id FROM media WHERE id = ? AND user_id = ?', [mediaId, userId]))) continue;
      const item = newAlbumItem(albumId, mediaId, userId, clock);
      const found = await tx.getOptional<{ deleted_at: string | null }>('SELECT deleted_at FROM album_items WHERE id = ? AND user_id = ?', [item.id, userId]);
      if (found?.deleted_at === null) continue;
      if (found) {
        await tx.execute('UPDATE album_items SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ?', [item.updated_at, item.id, userId]);
      } else {
        // O PowerSync não envia coluna NULL numa linha nova. Outro aparelho pode ter posto e tirado esta foto do álbum (o id é
        // o mesmo): nascer excluída e reviver na mesma transação faz o `deleted_at` vazio chegar ao servidor.
        await tx.execute(`INSERT INTO album_items (${BASE}, album_id, media_id) VALUES (?, ?, ?, ?, ?, ?, ?)`, [item.id, userId, item.created_at, item.updated_at, item.updated_at, albumId, mediaId]);
        await tx.execute('UPDATE album_items SET deleted_at = NULL WHERE id = ? AND user_id = ?', [item.id, userId]);
      }
      added.push(mediaId);
    }
    return added;
  };
  const alive = async (tx: LocalQueries, id: string) => {
    if (!(await tx.getOptional('SELECT id FROM albums WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [id, userId]))) throw new RepositoryError('not_found');
  };
  const setDeleted = (id: string, deleted: boolean) =>
    write((tx) => {
      const at = nowIso(clock);
      return tx.execute(`UPDATE albums SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS ${deleted ? 'NULL' : 'NOT NULL'}`, [deleted ? at : null, at, id, userId]);
    });

  return {
    createAlbum: (name, mediaIds) =>
      write(async (tx) => {
        const a = newAlbum(name, userId, clock);
        await tx.execute(`INSERT INTO albums (${BASE}, name) VALUES (?, ?, ?, ?, NULL, ?)`, [a.id, userId, a.created_at, a.updated_at, a.name]);
        await put(tx, a.id, mediaIds);
        return a.id;
      }),
    renameAlbum: (id, name) =>
      write(async (tx) => {
        const clean = albumName(name);
        await alive(tx, id);
        await tx.execute('UPDATE albums SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?', [clean, nowIso(clock), id, userId]);
      }),
    addToAlbum: (albumId, mediaIds) =>
      write(async (tx) => {
        await alive(tx, albumId);
        return put(tx, albumId, mediaIds);
      }),
    removeFromAlbum: (albumId, mediaIds) =>
      write(async (tx) => {
        const at = nowIso(clock);
        for (const mediaId of mediaIds) {
          await tx.execute('UPDATE album_items SET deleted_at = ?, updated_at = ? WHERE album_id = ? AND media_id = ? AND user_id = ? AND deleted_at IS NULL', [at, at, albumId, mediaId, userId]);
        }
      }),
    trashAlbum: (id) => setDeleted(id, true),
    restoreAlbum: (id) => setDeleted(id, false),
    purgeAlbums: (cutoff) =>
      write(async (tx) => {
        const rows = await tx.getAll<{ id: string; deleted_at: string }>('SELECT id, deleted_at FROM albums WHERE user_id = ? AND deleted_at IS NOT NULL', [userId]);
        for (const { id, deleted_at } of rows) {
          if (Date.parse(deleted_at) >= Date.parse(cutoff)) continue;
          await tx.execute('DELETE FROM album_items WHERE album_id = ? AND user_id = ?', [id, userId]);
          await tx.execute('DELETE FROM albums WHERE id = ? AND user_id = ?', [id, userId]);
        }
      }),
  };
}
