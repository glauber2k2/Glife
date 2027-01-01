// Cofre no banco do aparelho: linhas cifradas, sempre do dono da sessão. Uma versão só deixa de ter cópia em `vault_unsent`
// quando o servidor confirma (unsent.ts); se a sincronização apagar a linha recusada, a cópia continua valendo.
import { RepositoryError, guardRules, nowIso, repositoryErrorOf, type LocalDb, type LocalQueries, type Unsubscribe } from '@glife/domain/core';
import { orderVersions, type NewVersion, type SealedItem, type SealedVersion, type UnsentVersion, type VaultRecord, type VaultRepository } from '@glife/domain/vault';

type VaultRow = Omit<VaultRecord, 'kdf'> & { kdf: string };
type UnsentRow = { id: string; vault_id: string; item_id: string; sealed: string; created_at: string; error: string | null };

const parseKdf = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

export async function insertUnsent(q: LocalQueries, userId: string, v: NewVersion, error: string | null = null) {
  await q.execute('INSERT INTO vault_unsent (id, user_id, vault_id, item_id, sealed, created_at, error) VALUES (?, ?, ?, ?, ?, ?, ?)', [v.id, userId, v.vaultId, v.itemId, v.sealed, v.createdAt, error]);
}

export function createLocalVault(db: LocalDb, userId: string, clock: () => Date = () => new Date()): VaultRepository {
  const unsentRows = (q: LocalQueries) =>
    q.getAll<UnsentRow>('SELECT id, vault_id, item_id, sealed, created_at, error FROM vault_unsent WHERE user_id = ? ORDER BY created_at, id', [userId]);

  const read = async (): Promise<SealedItem[]> => {
    // As cópias primeiro: se uma for confirmada entre as leituras, a linha definitiva já está na leitura seguinte.
    const copies = await unsentRows(db);
    const items = await db.getAll<{ id: string; deleted_at: string | null }>('SELECT id, deleted_at FROM vault_items WHERE user_id = ?', [userId]);
    const rows = await db.getAll<{ id: string; item_id: string; sealed: string; created_at: string }>('SELECT id, item_id, sealed, created_at FROM vault_versions WHERE user_id = ?', [userId]);
    const deleted = new Map(items.map((i) => [i.id, i.deleted_at]));
    const versions = new Map<string, Map<string, SealedVersion>>(items.map((i) => [i.id, new Map()]));
    for (const r of [...copies, ...rows]) {
      if (!versions.has(r.item_id)) versions.set(r.item_id, new Map());
      versions.get(r.item_id)!.set(r.id, { id: r.id, sealed: r.sealed, createdAt: r.created_at });
    }
    const waiting = new Set(copies.map((c) => c.item_id));
    return [...versions]
      // Item sem versão: a sincronização ainda está trazendo o resto.
      .filter(([, found]) => found.size > 0)
      .map(([id, found]) => ({ id, deletedAt: deleted.get(id) ?? null, versions: orderVersions([...found.values()]), unsent: waiting.has(id) }));
  };

  const watch = <T>(sql: string, params: string[], load: () => Promise<T>, listener: (value: T) => void, onError?: (e: RepositoryError) => void): Unsubscribe => {
    let active = true;
    let round = 0;
    const fail = (e: unknown) => active && onError?.(repositoryErrorOf(e));
    const off = db.watch(
      sql,
      params,
      () => {
        const mine = ++round;
        void load().then((value) => active && mine === round && listener(value), fail);
      },
      fail,
    );
    return () => {
      active = false;
      off();
    };
  };

  const loadVault = async (): Promise<VaultRecord | null> => {
    const row = await db.getOptional<VaultRow>(
      'SELECT id, format, kdf, wrapped_master, wrapped_recovery, recovery_created_at, updated_at FROM vaults WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at LIMIT 1',
      [userId],
    );
    return row && { ...row, kdf: parseKdf(row.kdf) };
  };

  const itemExists = async (q: LocalQueries, id: string) => (await q.getOptional('SELECT id FROM vault_items WHERE id = ? AND user_id = ?', [id, userId])) !== null;
  const insertItem = (q: LocalQueries, id: string, vaultId: string, at: string) =>
    q.execute('INSERT INTO vault_items (id, user_id, vault_id, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, NULL)', [id, userId, vaultId, at, at]);

  return {
    watchVault: (listener, onError) => watch('SELECT id, updated_at FROM vaults WHERE user_id = ?', [userId], loadVault, listener, onError),
    watchItems: (listener, onError) =>
      watch(
        `SELECT (SELECT group_concat(id || coalesce(deleted_at, '')) FROM vault_items WHERE user_id = ?) AS i,
          (SELECT group_concat(id) FROM vault_versions WHERE user_id = ?) AS v,
          (SELECT group_concat(id || coalesce(error, '')) FROM vault_unsent WHERE user_id = ?) AS u`,
        [userId, userId, userId],
        read,
        listener,
        onError,
      ),
    items: () => guardRules(read),
    unsent: () =>
      guardRules(async () =>
        (await unsentRows(db)).map((r): UnsentVersion => ({ id: r.id, vaultId: r.vault_id, itemId: r.item_id, sealed: r.sealed, createdAt: r.created_at, error: r.error })),
      ),
    addVersions: (versions) =>
      guardRules(async () => {
        if (versions.some((v) => !v.id || !v.vaultId || !v.itemId || !v.sealed || !v.createdAt)) throw new RepositoryError('validation');
        await db.writeTransaction(async (tx) => {
          const at = nowIso(clock);
          for (const v of versions) {
            if (!(await itemExists(tx, v.itemId))) await insertItem(tx, v.itemId, v.vaultId, at);
            await tx.execute('INSERT INTO vault_versions (id, user_id, item_id, sealed, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?, NULL)', [v.id, userId, v.itemId, v.sealed, v.createdAt, at]);
            await insertUnsent(tx, userId, v);
          }
        });
      }),
    trash: (ids) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          const at = nowIso(clock);
          for (const id of ids) {
            if (!(await itemExists(tx, id))) {
              // Só existe a cópia não enviada: o item volta a existir para poder ir à lixeira.
              const copy = await tx.getOptional<{ vault_id: string }>('SELECT vault_id FROM vault_unsent WHERE item_id = ? AND user_id = ? LIMIT 1', [id, userId]);
              if (!copy) continue;
              await insertItem(tx, id, copy.vault_id, at);
            }
            await tx.execute('UPDATE vault_items SET deleted_at = ?, updated_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NULL', [at, at, id, userId]);
          }
        }),
      ),
    restore: (ids) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          for (const id of ids) await tx.execute('UPDATE vault_items SET deleted_at = NULL, updated_at = ? WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL', [nowIso(clock), id, userId]);
        }),
      ),
    purge: (ids) =>
      guardRules(() =>
        db.writeTransaction(async (tx) => {
          const gone: string[] = [];
          for (const id of ids) {
            if (!(await tx.getOptional('SELECT id FROM vault_items WHERE id = ? AND user_id = ? AND deleted_at IS NOT NULL', [id, userId]))) continue;
            // O item primeiro: no servidor, as versões somem junto com ele.
            await tx.execute('DELETE FROM vault_items WHERE id = ? AND user_id = ?', [id, userId]);
            await tx.execute('DELETE FROM vault_versions WHERE item_id = ? AND user_id = ?', [id, userId]);
            await tx.execute('DELETE FROM vault_unsent WHERE item_id = ? AND user_id = ?', [id, userId]);
            gone.push(id);
          }
          return gone;
        }),
      ),
  };
}
