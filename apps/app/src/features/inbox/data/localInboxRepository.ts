import { newId, nowIso, type LocalDb, type LocalQueries } from '@glife/domain/core';
import type { InboxDraft, InboxEntry, InboxRepository } from '@glife/domain/inbox';

const draftQuery = `SELECT capture_id AS id, text FROM inbox_drafts WHERE user_id = ? AND deleted_at IS NULL
  ORDER BY updated_at DESC, capture_id DESC LIMIT 1`;
const listQuery = 'SELECT * FROM inbox_entries WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at DESC, id DESC';

function sameVersion(stored: Pick<InboxDraft, 'text'> | null, draft: InboxDraft) {
  if (!stored) return false;
  if (stored.text !== draft.text) throw new Error('Identidade do rascunho já usada por outro texto.');
  return true;
}

export function createLocalInboxRepository(db: LocalDb, userId: string, clock?: () => Date): InboxRepository {
  const keptVersion = (tx: LocalQueries, id: string) =>
    tx.getOptional<{ text: string }>('SELECT text FROM inbox_entries WHERE id = ? AND user_id = ?', [id, userId]);
  const findDraft = (tx: LocalQueries, versionId: string | null) =>
    tx.getOptional<{ id: string; text: string }>(
      'SELECT id, text FROM inbox_drafts WHERE user_id = ? AND capture_id = ? AND deleted_at IS NULL',
      [userId, versionId],
    );

  return {
    getDraft: () => db.getOptional<InboxDraft>(draftQuery, [userId]),
    writeDraft: (draft, baseId) => db.writeTransaction(async (tx) => {
      const { id, text } = draft;
      if (sameVersion(await findDraft(tx, id), draft) || sameVersion(await keptVersion(tx, id), draft)) return;

      const at = nowIso(clock);
      if (text === '') {
        await tx.execute(
          'UPDATE inbox_drafts SET text = ?, deleted_at = ?, updated_at = ? WHERE user_id = ? AND capture_id = ? AND deleted_at IS NULL',
          ['', at, at, userId, baseId],
        );
        return;
      }
      const base = await findDraft(tx, baseId);
      if (base) {
        await tx.execute(
          'UPDATE inbox_drafts SET capture_id = ?, text = ?, updated_at = ? WHERE id = ? AND user_id = ?',
          [id, text, at, base.id, userId],
        );
      } else {
        // A versão-base pode ter sido editada ou guardada por outra aba. O novo texto ganha seu próprio rascunho.
        await tx.execute(
          'INSERT INTO inbox_drafts (id, user_id, capture_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          [newId(), userId, id, text, at, at],
        );
      }
    }),
    keep: (draft, baseId) => db.writeTransaction(async (tx) => {
      const { id, text } = draft;
      if (!text.trim() || sameVersion(await keptVersion(tx, id), draft)) return;
      const at = nowIso(clock);
      await tx.execute(
        'INSERT INTO inbox_entries (id, user_id, text, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
        [id, userId, text, at, at],
      );
      await tx.execute(
        `UPDATE inbox_drafts SET text = ?, deleted_at = ?, updated_at = ?
          WHERE user_id = ? AND capture_id IN (?, ?) AND deleted_at IS NULL`,
        ['', at, at, userId, id, baseId],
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
