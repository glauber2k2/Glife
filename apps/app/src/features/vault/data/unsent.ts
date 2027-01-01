// Versões que o servidor ainda não confirmou. A cópia nasce junto com a versão (localVault.ts) e só sai daqui quando o
// servidor aceita a linha. Uma recusa nunca apaga senha: fica marcada e é tentada de novo.
import type { LocalDb } from '@glife/domain/core';
import type { UnsentVersion, VaultRepository } from '@glife/domain/vault';

import { isFatalUploadError, type CrudOp, type UploadOutcome } from '@/shared/lib/powersync/connector';

import { insertUnsent } from './localVault';

const TABLES = new Set(['vault_items', 'vault_versions']);

const puts = (ops: CrudOp[], table: string) => ops.filter((op) => op.op === 'PUT' && op.table === table);

/** Liga o envio da fila às cópias: aceita, a cópia sai; recusada, ganha o código do erro. */
export function createUploadOutcome(db: () => LocalDb): UploadOutcome {
  return {
    async accepted(ops) {
      for (const op of puts(ops, 'vault_versions')) await db().execute('DELETE FROM vault_unsent WHERE id = ?', [op.id]);
    },
    async refused(ops, code) {
      if (!ops.some((op) => TABLES.has(op.table))) return;
      for (const op of puts(ops, 'vault_versions')) await db().execute('UPDATE vault_unsent SET error = ? WHERE id = ?', [code, op.id]);
    },
  };
}

export interface VaultSender {
  /** Garante o item e a versão no servidor. Repetir não muda nada. */
  send(version: UnsentVersion): Promise<void>;
}

/** Tenta de novo o que não foi confirmado. Devolve quantas o servidor ainda não tem. */
export async function resendUnsent(repo: VaultRepository, db: LocalDb, sender: VaultSender): Promise<number> {
  const waiting = await repo.unsent();
  let sent = 0;
  for (const v of waiting) {
    try {
      await sender.send(v);
      sent++;
      // A linha recusada sumiu daqui e só volta com a sincronização: até lá, a cópia é o que aparece na lista.
      await db.execute('DELETE FROM vault_unsent WHERE id = ? AND EXISTS (SELECT 1 FROM vault_versions WHERE id = ?)', [v.id, v.id]);
    } catch (e) {
      // Sem rede ou servidor fora: as próximas também falhariam.
      if (!isFatalUploadError(e)) break;
      await db.execute('UPDATE vault_unsent SET error = ? WHERE id = ?', [(e as { code: string }).code, v.id]);
    }
  }
  return waiting.length - sent;
}

// ---------- Ao sair da conta ----------
// O banco do aparelho é apagado ao sair, inclusive quando é o servidor que encerra a sessão. As cópias (cifradas) esperam fora dele.

export interface StashStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

const KEY = 'glife.vault.unsent';
type Stashed = UnsentVersion & { userId: string };

async function readStash(storage: StashStorage): Promise<Stashed[]> {
  const text = await storage.getItem(KEY);
  if (!text) return [];
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list) ? (list as Stashed[]) : [];
  } catch {
    return [];
  }
}

export async function stashUnsent(db: LocalDb, storage: StashStorage): Promise<void> {
  const rows = await db.getAll<Stashed>('SELECT id, user_id AS userId, vault_id AS vaultId, item_id AS itemId, sealed, created_at AS createdAt, error FROM vault_unsent');
  if (!rows.length) return;
  const merged = new Map([...(await readStash(storage)), ...rows].map((v) => [v.id, v]));
  await storage.setItem(KEY, JSON.stringify([...merged.values()]));
}

/** Devolve ao banco as cópias deste dono; só depois de gravadas saem do lugar onde esperavam. */
export async function restoreStash(db: LocalDb, storage: StashStorage, userId: string): Promise<void> {
  const all = await readStash(storage);
  const mine = all.filter((v) => v.userId === userId);
  if (!mine.length) return;
  await db.writeTransaction(async (tx) => {
    for (const v of mine) {
      if (!(await tx.getOptional('SELECT id FROM vault_unsent WHERE id = ?', [v.id]))) await insertUnsent(tx, userId, v, v.error);
    }
  });
  const others = all.filter((v) => v.userId !== userId);
  if (others.length) await storage.setItem(KEY, JSON.stringify(others));
  else await storage.removeItem(KEY);
}
