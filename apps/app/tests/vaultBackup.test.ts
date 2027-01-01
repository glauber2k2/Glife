import type { SealedItem, VaultRecord } from '@glife/domain/vault';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { backupPlace, createBackupRunner, type BackupFiles } from '../src/features/vault/data/backup';
import { createGeneratedLog } from '../src/features/vault/data/generatedLog';
import { kitHtml } from '../src/features/vault/data/kitPaper';
import { vaultLocalTables, vaultTables } from '../src/features/vault/data/schema';
import { createSensitiveCopy } from '../src/features/vault/data/sensitiveCopy';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

const record: VaultRecord = { id: 'cofre', format: 1, kdf: {}, wrapped_master: 'm', wrapped_recovery: 'r', recovery_created_at: 'x', updated_at: 'x' };
const items = (n: number): SealedItem[] => [{ id: 'i', deletedAt: null, unsent: false, versions: Array.from({ length: n }, (_, k) => ({ id: `v${k}`, sealed: `s${k}`, createdAt: '2026-12-31T10:00:00.000Z' })) }];
const memory = () => {
  const box = new Map<string, string>();
  return { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => void box.set(k, v), removeItem: async (k: string) => void box.delete(k) };
};

describe('backup em dois arquivos', () => {
  let disk: Map<string, string>;
  let broken: Set<string>;
  let picks: (string | null)[];
  let files: BackupFiles;
  let now: Date;
  const runner = (storage = memory()) => createBackupRunner({ files, storage, userId: 'u', now: () => now });
  beforeEach(() => {
    disk = new Map();
    broken = new Set();
    picks = ['content://com.google.android.apps.docs.storage/a', 'content://com.google.android.apps.docs.storage/b'];
    now = new Date('2026-12-31T12:00:00.000Z');
    files = {
      pick: async () => picks.shift() ?? null,
      persisted: async (uri) => !broken.has(uri),
      release: async () => undefined,
      write: async (uri, text) => void disk.set(uri, text),
      read: async (uri) => disk.get(uri) ?? '',
    };
  });
  const later = (hours: number) => (now = new Date(now.getTime() + hours * 3_600_000));

  it('reveza os arquivos e só conta depois de reler igual', async () => {
    const b = runner();
    expect(await b.choose()).toBe(2);
    expect(await b.run(record, items(1))).toBe('ok');
    later(1);
    expect(await b.run(record, items(2))).toBe('ok');
    const sizes = [...disk.values()].map((t) => JSON.parse(t).items[0].versions.length);
    expect(sizes).toEqual([1, 2]);
    expect((await b.state()).lastAt).toBe(now.toISOString());
  });

  it('gravação cortada: o outro arquivo continua bom e a data não muda', async () => {
    const b = runner();
    await b.choose();
    await b.run(record, items(1));
    const [first] = disk.keys();
    const before = (await b.state()).lastAt;
    later(1);
    files.write = async (uri, text) => void disk.set(uri, text.slice(0, 30));
    expect(await b.run(record, items(2))).toBe('failed');
    expect(JSON.parse(disk.get(first!)!).items[0].versions).toHaveLength(1);
    expect(await b.state()).toMatchObject({ lastAt: before, problem: 'failed' });
  });

  it('permissão perdida em um: usa o outro; nos dois: avisa', async () => {
    const b = runner();
    await b.choose();
    broken.add('content://com.google.android.apps.docs.storage/a');
    expect(await b.run(record, items(1))).toBe('ok');
    broken.add('content://com.google.android.apps.docs.storage/b');
    expect(await b.run(record, items(2))).toBe('lost');
    expect((await b.state()).problem).toBe('lost');
  });

  it('sozinho: lê o banco na hora e nunca troca um backup com senhas por um vazio', async () => {
    const b = runner();
    await b.choose();
    await b.auto(record, async () => items(1));
    later(25);
    expect(await b.auto(record, async () => [])).toBe(false);
    expect([...disk.values()].map((t) => JSON.parse(t).items.length)).toEqual([1]);
    expect(await b.auto(record, async () => items(2))).toBe(true);
    expect([...disk.values()].map((t) => JSON.parse(t).items[0].versions.length)).toEqual([1, 2]);
  });

  it('sozinho: só se algo mudou e no máximo uma vez por dia', async () => {
    const b = runner();
    expect(await b.auto(record, async () => items(1))).toBe(false);
    await b.choose();
    expect(await b.auto(record, async () => items(1))).toBe(true);
    expect(await b.auto(record, async () => items(2))).toBe(false);
    later(25);
    expect(await b.auto(record, async () => items(1))).toBe(false);
    expect(await b.auto(record, async () => items(2))).toBe(true);
  });

  it('cancelar tudo não perde o lugar de antes; só um arquivo também serve', async () => {
    const b = runner();
    await b.choose();
    picks = [];
    expect(await b.choose()).toBe(0);
    expect((await b.state()).files).toHaveLength(2);
    picks = ['content://com.android.externalstorage.documents/x', null];
    expect(await b.choose()).toBe(1);
    expect(backupPlace((await b.state()).files[0]!.uri)).toBe('phone');
    expect(backupPlace('content://com.google.android.apps.docs.storage/a')).toBe('drive');
  });
});

describe('copiar senha', () => {
  it('limpa depois do prazo, só se ainda for ela', async () => {
    vi.useFakeTimers();
    let board = '';
    const copy = createSensitiveCopy({ write: async (t) => void (board = t), read: async () => board });
    await copy('segredo', 60_000);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(board).toBe('segredo');
    await vi.advanceTimersByTimeAsync(1_000);
    expect(board).toBe('');
    await copy('segredo', 60_000);
    board = 'outra coisa';
    await vi.advanceTimersByTimeAsync(60_000);
    expect(board).toBe('outra coisa');
    vi.useRealTimers();
  });

  it('copiar de novo recomeça o prazo', async () => {
    vi.useFakeTimers();
    let board = '';
    const copy = createSensitiveCopy({ write: async (t) => void (board = t), read: async () => null });
    await copy('a', 60_000);
    await vi.advanceTimersByTimeAsync(40_000);
    await copy('b', 60_000);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(board).toBe('b');
    await vi.advanceTimersByTimeAsync(20_000);
    expect(board).toBe('');
    vi.useRealTimers();
  });
});

it('guarda só as 20 últimas senhas geradas, por 30 dias', async () => {
  const db = await createSqliteLocalDb({ ...vaultTables, ...vaultLocalTables });
  let now = new Date('2026-12-01T00:00:00.000Z');
  const log = createGeneratedLog(db, 'u', () => now);
  const add = (n: number) => log.add({ id: `g${n}`, vaultId: 'c', itemId: `i${n}`, sealed: `s${n}`, createdAt: now.toISOString() });
  await add(0);
  now = new Date('2026-12-31T12:00:00.000Z');
  for (let n = 1; n <= 22; n++) {
    now = new Date(now.getTime() + 1000);
    await add(n);
  }
  const ids = (await log.list()).map((i) => i.versions[0]!.id);
  expect(ids).toHaveLength(20);
  expect([ids[0], ids.at(-1)]).toEqual(['g22', 'g3']);
});

it('o papel do kit traz o código e a data, nada mais do dono', () => {
  const html = kitHtml('S34W-NJYC-SQ7C-ZM6H-TB9X-9NEP-TZCD-KPPV-BJJX', new Date(2026, 11, 31));
  expect(html).toContain('S34W');
  expect(html).toContain('31/12/2026');
  expect(html).toContain('<svg');
  expect(html).not.toContain('http-equiv="refresh"');
  expect(html).not.toMatch(/src="http|href="http/);
});
