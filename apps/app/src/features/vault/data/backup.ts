// Backup em dois arquivos que se revezam, no lugar que o dono escolheu. Só conta como feito depois de relido e igual: uma
// gravação interrompida nunca estraga o único bom. Testável, sem dependência nativa.
import { backupStamp, buildBackup, type SealedItem, type VaultRecord } from '@glife/domain/vault';
import { z } from 'zod';

import type { StashStorage } from './unsent';

export interface BackupFiles {
  /** null: o dono cancelou */
  pick(name: string): Promise<string | null>;
  /** o Android ainda deixa regravar? */
  persisted(uri: string): Promise<boolean>;
  release(uri: string): Promise<void>;
  write(uri: string, text: string): Promise<void>;
  read(uri: string): Promise<string>;
}

const schema = z.object({
  files: z.array(z.object({ uri: z.string(), at: z.string().nullable() })),
  /** último backup conferido */
  lastAt: z.string().nullable(),
  lastTestAt: z.string().nullable(),
  stamp: z.string().nullable(),
  problem: z.enum(['lost', 'failed']).nullable(),
});
export type BackupState = z.infer<typeof schema>;
export type BackupOutcome = 'ok' | 'lost' | 'failed';

const EMPTY: BackupState = { files: [], lastAt: null, lastTestAt: null, stamp: null, problem: null };
const DAY = 24 * 60 * 60_000;
export const BACKUP_NAMES = ['cofre-a.glifecofre', 'cofre-b.glifecofre'] as const;

export type BackupPlace = 'drive' | 'phone' | 'other';
export function backupPlace(uri: string): BackupPlace {
  const authority = /^content:\/\/([^/]+)/.exec(uri)?.[1] ?? '';
  if (authority.startsWith('com.google.android.apps.docs')) return 'drive';
  return /externalstorage|providers\.(downloads|media)|^media$/.test(authority) ? 'phone' : 'other';
}

export interface BackupRunner {
  state(): Promise<BackupState>;
  /** Escolhe os dois arquivos. Devolve quantos ficaram; 0: nada mudou. */
  choose(): Promise<number>;
  run(record: VaultRecord, items: readonly SealedItem[]): Promise<BackupOutcome>;
  /** Faz sozinho, se já for hora e algo mudou. Lê o banco na hora: a lista da tela pode ainda estar vazia ao entrar na conta. */
  auto(record: VaultRecord, load: () => Promise<readonly SealedItem[]>): Promise<boolean>;
  /** o arquivo do último backup conferido */
  latest(): Promise<string | null>;
  tested(): Promise<void>;
}

export function createBackupRunner({ files, storage, userId, now }: { files: BackupFiles; storage: StashStorage; userId: string; now: () => Date }): BackupRunner {
  const key = `glife.vault.backup.${userId}`;
  const state = async (): Promise<BackupState> => {
    try {
      return schema.parse(JSON.parse((await storage.getItem(key)) ?? 'null'));
    } catch {
      return EMPTY;
    }
  };
  const save = (next: BackupState) => storage.setItem(key, JSON.stringify(next));
  const oldestFirst = (s: BackupState) => [...s.files].sort((a, b) => (a.at ?? '').localeCompare(b.at ?? ''));
  let running: Promise<BackupOutcome> | null = null;

  const attempt = async (record: VaultRecord, items: readonly SealedItem[]): Promise<BackupOutcome> => {
    const before = await state();
    const at = now();
    const text = buildBackup(record, items, at);
    let problem: 'lost' | 'failed' = 'lost';
    for (const file of oldestFirst(before)) {
      if (!(await files.persisted(file.uri).catch(() => false))) continue;
      problem = 'failed';
      try {
        await files.write(file.uri, text);
        if ((await files.read(file.uri)) !== text) break;
      } catch {
        // O outro arquivo é o único bom agora: não se mexe nele.
        break;
      }
      const iso = at.toISOString();
      await save({ ...before, files: before.files.map((f) => (f.uri === file.uri ? { ...f, at: iso } : f)), lastAt: iso, stamp: backupStamp(record, items), problem: null });
      return 'ok';
    }
    await save({ ...before, problem });
    return problem;
  };

  const run = (record: VaultRecord, items: readonly SealedItem[]) => (running ??= attempt(record, items).finally(() => (running = null)));

  return {
    state,
    async choose() {
      const picked: string[] = [];
      for (const name of BACKUP_NAMES) {
        const uri = await files.pick(name);
        if (!uri) break;
        picked.push(uri);
      }
      if (!picked.length) return 0;
      const before = await state();
      for (const f of before.files) if (!picked.includes(f.uri)) await files.release(f.uri).catch(() => undefined);
      await save({ ...EMPTY, lastTestAt: before.lastTestAt, files: picked.map((uri) => ({ uri, at: null })) });
      return picked.length;
    },
    run,
    async auto(record, load) {
      const s = await state();
      if (!s.files.length) return false;
      if (s.lastAt !== null && now().getTime() - Date.parse(s.lastAt) < DAY) return false;
      const items = await load();
      // Cofre sem nenhum item logo depois de um backup com itens: mais provável que ainda não tenha chegado tudo.
      if ((!items.length && s.lastAt !== null) || s.stamp === backupStamp(record, items)) return false;
      await run(record, items);
      return true;
    },
    async latest() {
      return oldestFirst(await state()).filter((f) => f.at).at(-1)?.uri ?? null;
    },
    tested: async () => save({ ...(await state()), lastTestAt: now().toISOString() }),
  };
}
