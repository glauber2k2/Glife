// Arquivo .glifecofre: as mesmas linhas cifradas do cofre e a chave embrulhada pelos dois caminhos. Abre sem servidor nem
// conta, no app ou na página tools/abrir-cofre. Nada aqui está aberto.
import { sha256 } from '@noble/hashes/sha2.js';
import { z } from 'zod';

import { VaultOpenError, toBase64, utf8, type VaultKey } from './bytes.ts';
import { parseKit } from './kit.ts';
import type { SealedItem, VaultRecord } from './repository.ts';
import { SEALED_MAX, openItem } from './seal.ts';
import { unwrapWithKit, unwrapWithMaster, type Kdf } from './wrap.ts';

const TYPE = 'glifecofre';
const FORMAT = 1;
const DAY = 24 * 60 * 60_000;
const TRASH_DAYS = 30;
/** Sem backup há mais tempo que isto, a lixeira não se limpa sozinha. */
export const BACKUP_STALE_DAYS = 7;

const id = z.string().min(1).max(64);
const schema = z.object({
  type: z.literal(TYPE),
  format: z.literal(FORMAT),
  createdAt: z.string(),
  vault: z.object({
    id,
    format: z.number().int(),
    kdf: z.unknown(),
    wrapped_master: z.string().max(1000),
    wrapped_recovery: z.string().max(1000),
    recovery_created_at: z.string(),
  }),
  items: z.array(z.object({ id, deletedAt: z.string().nullable(), versions: z.array(z.object({ id, createdAt: z.string(), sealed: z.string().max(SEALED_MAX) })).min(1) })),
});
export type BackupContent = z.infer<typeof schema>;

export type BackupProblem = 'not_backup' | 'newer' | 'damaged';
export class BackupError extends Error {
  readonly problem: BackupProblem;
  constructor(problem: BackupProblem) {
    super(problem);
    this.name = 'BackupError';
    this.problem = problem;
  }
}

const time = (iso: string) => Date.parse(iso.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00'));

export function buildBackup(record: VaultRecord, items: readonly SealedItem[], now: Date): string {
  const { updated_at: _, ...vault } = record;
  const content: BackupContent = {
    type: TYPE,
    format: FORMAT,
    createdAt: now.toISOString(),
    vault,
    items: items.map((i) => ({ id: i.id, deletedAt: i.deletedAt, versions: i.versions.map((v) => ({ id: v.id, createdAt: v.createdAt, sealed: v.sealed })) })),
  };
  return JSON.stringify(content);
}

/** Muda quando o backup ficaria diferente (fora a data). */
export function backupStamp(record: VaultRecord, items: readonly SealedItem[]): string {
  const parts = items.map((i) => [i.id, i.deletedAt ?? '', ...i.versions.map((v) => v.id)].join()).sort();
  return toBase64(sha256(utf8([record.wrapped_master, record.wrapped_recovery, ...parts].join('\n'))));
}

export function readBackup(text: string): BackupContent {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError(text.startsWith(`{"type":"${TYPE}"`) ? 'damaged' : 'not_backup');
  }
  const head = raw as { type?: unknown; format?: unknown } | null;
  if (head?.type !== TYPE) throw new BackupError('not_backup');
  if (typeof head.format === 'number' && head.format > FORMAT) throw new BackupError('newer');
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new BackupError('damaged');
  return parsed.data;
}

/** Só com o que está no arquivo, como faria um aparelho novo. */
export async function openBackup({ vault }: BackupContent, secret: { master: string } | { kit: string }, kdf: Kdf): Promise<VaultKey> {
  if ('master' in secret) return unwrapWithMaster(vault.wrapped_master, secret.master, vault.id, vault.kdf, kdf);
  const parsed = parseKit(secret.kit);
  if (!parsed.ok) throw new VaultOpenError();
  return unwrapWithKit(vault.wrapped_recovery, parsed.code, vault.id);
}

/** Listas de ids de itens. */
export interface BackupCheck {
  total: number;
  /** alguma versão não abre */
  unreadable: string[];
  /** no cofre há algo que o arquivo não tem (mudou depois dele) */
  missing: string[];
  /** a mesma versão com conteúdo diferente */
  different: string[];
  /** só no arquivo (excluídos de vez depois dele) */
  extra: string[];
}

export function checkBackup(backup: BackupContent, key: VaultKey, items: readonly SealedItem[]): BackupCheck {
  const opens = (itemId: string, versionId: string, sealed: string) => {
    try {
      openItem(key, { vaultId: backup.vault.id, itemId, versionId }, sealed);
      return true;
    } catch {
      return false;
    }
  };
  const saved = new Map(backup.items.map((i) => [i.id, new Map(i.versions.map((v) => [v.id, v.sealed]))]));
  const here = new Set(items.map((i) => i.id));
  const where = (test: (item: SealedItem) => boolean) => items.filter(test).map((i) => i.id);
  return {
    total: backup.items.length,
    unreadable: backup.items.filter((i) => !i.versions.every((v) => opens(i.id, v.id, v.sealed))).map((i) => i.id),
    missing: where((i) => i.versions.some((v) => !saved.get(i.id)?.has(v.id))),
    different: where((i) => i.versions.some((v) => (saved.get(i.id)?.get(v.id) ?? v.sealed) !== v.sealed)),
    extra: backup.items.filter((i) => !here.has(i.id)).map((i) => i.id),
  };
}

export const isBackupStale = (lastAt: string | null, now: Date): boolean => lastAt === null || now.getTime() - time(lastAt) > BACKUP_STALE_DAYS * DAY;

/** O que já pode sair da lixeira sozinho. Com o backup parado, nada. */
export function trashDue(items: readonly SealedItem[], lastBackupAt: string | null, now: Date): string[] {
  if (isBackupStale(lastBackupAt, now)) return [];
  return items.filter((i) => i.deletedAt !== null && now.getTime() - time(i.deletedAt) > TRASH_DAYS * DAY).map((i) => i.id);
}
