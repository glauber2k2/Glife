// Galeria no banco do aparelho. SQL sempre parametrizado e só com linhas do dono da sessão.
import { RepositoryError, guardRules, nowIso, repositoryErrorOf, type LocalDb, type LocalQueries } from '@glife/domain/core';
import { CAPTION_MAX, clipText, newQueueEntry, type GalleryRepository, type GallerySnapshot, type MediaItem, type QueueEntry } from '@glife/domain/gallery';

import { createLocalAlbums, readAlbums } from './localAlbums';
import { galleryTables } from './schema';

const MEDIA_COLUMNS = ['id', ...galleryTables.media.columns.map((c) => c.name)] as (keyof MediaItem)[];
/** As datas da sincronização e as deste aparelho não têm o mesmo formato: comparar como data, nunca como texto. */
const time = (iso: string) => Date.parse(iso);
const QUEUE_COLUMNS = ['id', 'step', 'attempts', 'next_at', 'pause', 'created_at'] as const;

export function createLocalGallery(db: LocalDb, userId: string, clock: () => Date = () => new Date()): GalleryRepository {
  const has = async (q: LocalQueries, table: 'media' | 'media_queue', id: string) =>
    (await q.getOptional(`SELECT id FROM ${table} WHERE id = ? AND user_id = ?`, [id, userId])) !== null;
  const leave = (q: LocalQueries, id: string) => q.execute('DELETE FROM media_queue WHERE id = ? AND user_id = ?', [id, userId]);

  const read = async (): Promise<GallerySnapshot> => {
    // A fila primeiro: foto e fila entram juntas, então quem está na fila já tem a foto na leitura seguinte.
    const queue = await db.getAll<QueueEntry>(`SELECT ${QUEUE_COLUMNS.join(', ')} FROM media_queue WHERE user_id = ? ORDER BY created_at, id`, [userId]);
    const rows = await db.getAll<MediaItem>(`SELECT ${MEDIA_COLUMNS.join(', ')} FROM media WHERE user_id = ? ORDER BY taken_at DESC, created_at DESC, id`, [userId]);
    const trash = rows.filter((m) => m.deleted_at !== null).sort((a, b) => time(b.deleted_at!) - time(a.deleted_at!));
    return { media: rows.filter((m) => m.deleted_at === null), trash, trashed: trash.map((m) => m.id), queue, ...(await readAlbums(db, userId)) };
  };

  const setDeleted = (ids: string[], deleted: boolean) =>
    guardRules(() =>
      db.writeTransaction(async (tx) => {
        const at = nowIso(clock);
        for (const id of ids) {
          await tx.execute(`UPDATE media SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS ${deleted ? 'NULL' : 'NOT NULL'}`, [deleted ? at : null, at, id, userId]);
        }
      }),
    );

  return {
    snapshot: () => guardRules(read),
    watch: (listener, onError) => {
      const fail = (e: unknown) => onError?.(repositoryErrorOf(e));
      // Sinal de mudança: qualquer linha das tabelas. Não basta a maior data: num aparelho com o relógio atrasado ela não muda.
      const mark = (table: string) => `(SELECT group_concat(id || updated_at || coalesce(deleted_at, '')) FROM ${table} WHERE user_id = ?)`;
      const sql = `SELECT ${mark('media')} AS m, ${mark('albums')} AS a, ${mark('album_items')} AS i,
        (SELECT group_concat(id || step || attempts || next_at || coalesce(pause, '')) FROM media_queue WHERE user_id = ?) AS q`;
      return db.watch(sql, [userId, userId, userId, userId], () => void read().then(listener, fail), fail);
    },
    add: (media) =>
      guardRules(async () => {
        if (media.user_id !== userId) throw new RepositoryError('validation');
        await db.writeTransaction(async (tx) => {
          const found = await tx.getOptional<{ uploaded_at: string | null }>('SELECT uploaded_at FROM media WHERE id = ? AND user_id = ?', [media.id, userId]);
          if (!found) {
            await tx.execute(
              `INSERT INTO media (${MEDIA_COLUMNS.join(', ')}) VALUES (${MEDIA_COLUMNS.map(() => '?').join(', ')})`,
              MEDIA_COLUMNS.map((c) => media[c]),
            );
          }
          if (found?.uploaded_at || (await has(tx, 'media_queue', media.id))) return;
          const e = newQueueEntry(media.id, clock());
          await tx.execute('INSERT INTO media_queue (id, user_id, step, attempts, next_at, pause, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', [e.id, userId, e.step, e.attempts, e.next_at, e.pause, e.created_at]);
        });
      }),
    exists: (id) => guardRules(() => has(db, 'media', id)),
    saveQueue: (entries) =>
      guardRules(async () => {
        if (!entries.length) return;
        await db.writeTransaction(async (tx) => {
          for (const e of entries) {
            await tx.execute('UPDATE media_queue SET step = ?, attempts = ?, next_at = ?, pause = ? WHERE id = ? AND user_id = ?', [e.step, e.attempts, e.next_at, e.pause, e.id, userId]);
          }
        });
      }),
    leaveQueue: (id) => guardRules(() => leave(db, id)),
    confirmUpload: (id, sizes) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          const at = nowIso(clock);
          await tx.execute('UPDATE media SET uploaded_at = ?, bytes = ?, thumb_bytes = ?, updated_at = ? WHERE id = ? AND user_id = ?', [at, sizes.bytes, sizes.thumb_bytes, at, id, userId]);
          await leave(tx, id);
        }),
      ),

    setCaption: (id, caption) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          if (!(await has(tx, 'media', id))) throw new RepositoryError('not_found');
          await tx.execute('UPDATE media SET caption = ?, updated_at = ? WHERE id = ? AND user_id = ?', [clipText(caption, CAPTION_MAX), nowIso(clock), id, userId]);
        }),
      ),
    trash: (ids) => setDeleted(ids, true),
    restore: (ids) => setDeleted(ids, false),
    deleteForever: (ids) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          const gone: string[] = [];
          for (const id of ids) {
            if (!(await tx.getOptional('SELECT id FROM media WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL', [id, userId]))) continue;
            // O banco do aparelho não apaga em cascata.
            await tx.execute('DELETE FROM album_items WHERE media_id = ? AND user_id = ?', [id, userId]);
            await leave(tx, id);
            await tx.execute('DELETE FROM media WHERE id = ? AND user_id = ?', [id, userId]);
            gone.push(id);
          }
          return gone;
        }),
      ),
    expired: (cutoff) =>
      guardRules(async () => {
        const rows = await db.getAll<{ id: string; deleted_at: string }>('SELECT id, deleted_at FROM media WHERE user_id = ? AND deleted_at IS NOT NULL', [userId]);
        return rows.filter((r) => time(r.deleted_at) < time(cutoff)).map((r) => r.id);
      }),
    ...createLocalAlbums(db, userId, clock),
  };
}
