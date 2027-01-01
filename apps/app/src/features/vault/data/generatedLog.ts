// Últimas senhas geradas, cifradas e só neste aparelho: se o formulário se perder, a senha ainda está aqui.
import type { LocalDb } from '@glife/domain/core';
import type { NewVersion, SealedItem } from '@glife/domain/vault';

const KEEP = 20;
const MAX_AGE = 30 * 24 * 60 * 60_000;

export interface GeneratedLog {
  add(version: NewVersion): Promise<void>;
  /** da mais nova para a mais antiga */
  list(): Promise<SealedItem[]>;
}

export function createGeneratedLog(db: LocalDb, userId: string, clock: () => Date = () => new Date()): GeneratedLog {
  return {
    add: (v) =>
      db.writeTransaction(async (tx) => {
        await tx.execute('INSERT INTO vault_generated (id, user_id, item_id, sealed, created_at) VALUES (?, ?, ?, ?, ?)', [v.id, userId, v.itemId, v.sealed, v.createdAt]);
        await tx.execute('DELETE FROM vault_generated WHERE user_id = ? AND created_at < ?', [userId, new Date(clock().getTime() - MAX_AGE).toISOString()]);
        await tx.execute(`DELETE FROM vault_generated WHERE user_id = ? AND id NOT IN (SELECT id FROM vault_generated WHERE user_id = ? ORDER BY created_at DESC LIMIT ${KEEP})`, [userId, userId]);
      }),
    async list() {
      const rows = await db.getAll<{ id: string; item_id: string; sealed: string; created_at: string }>(
        'SELECT id, item_id, sealed, created_at FROM vault_generated WHERE user_id = ? ORDER BY created_at DESC',
        [userId],
      );
      return rows.map((r) => ({ id: r.item_id, deletedAt: null, unsent: false, versions: [{ id: r.id, sealed: r.sealed, createdAt: r.created_at }] }));
    },
  };
}
