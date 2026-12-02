import { nowIso, type LocalDb, type LocalQueries } from '@glife/domain/core';
import type { InboxDraft, InboxEntry, InboxRepository } from '@glife/domain/inbox';

const draftQuery = 'SELECT capture_id AS id, text FROM inbox_drafts WHERE id = ? AND user_id = ? AND deleted_at IS NULL';
const listQuery = 'SELECT * FROM inbox_entries WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id DESC';

export function createLocalInboxRepository(db: LocalDb, userId: string, clock?: () => Date): InboxRepository {
  // A linha do compositor tem a própria identidade da conta; capture_id segue o texto até a entrada pendente.
  const draftKey = [userId, userId];
  const entryExists = (tx: LocalQueries, id: string) =>
    tx.getOptional<{ id: string }>('SELECT id FROM inbox_entries WHERE id = ? AND user_id = ?', [id, userId]);

  return {
    getDraft: () => db.getOptional<InboxDraft>(draftQuery, draftKey),
    writeDraft: ({ id, text }) => db.writeTransaction(async (tx) => {
      if (await entryExists(tx, id)) return;
      const at = nowIso(clock);
      const exists = await tx.getOptional<{ id: string }>('SELECT id FROM inbox_drafts WHERE id = ? AND user_id = ?', draftKey);
      if (exists) {
        await tx.execute(
          'UPDATE inbox_drafts SET capture_id = ?, text = ?, updated_at = ?, deleted_at = NULL WHERE id = ? AND user_id = ?',
          [id, text, at, ...draftKey],
        );
      } else {
        await tx.execute(
          'INSERT INTO inbox_drafts (id, user_id, capture_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          [...draftKey, id, text, at, at],
        );
      }
    }),
    keep: ({ id, text }) => db.writeTransaction(async (tx) => {
      if (!text.trim() || await entryExists(tx, id)) return;
      const at = nowIso(clock);
      await tx.execute(
        'INSERT INTO inbox_entries (id, user_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [id, userId, text, at, at],
      );
      await tx.execute(
        'UPDATE inbox_drafts SET text = ?, deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND capture_id = ?',
        ['', at, at, ...draftKey, id],
      );
    }),
    list: () => db.getAll<InboxEntry>(listQuery, [userId]),
    watch: (onEntries, onError) => db.watch(listQuery, [userId], onEntries, onError),
    remove: (id) => {
      const at = nowIso(clock);
      return db.execute(
        'UPDATE inbox_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
        [at, at, id, userId],
      );
    },
  };
}
