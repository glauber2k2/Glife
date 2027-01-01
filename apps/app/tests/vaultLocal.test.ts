import type { LocalDb } from '@glife/domain/core';
import type { NewVersion, SealedItem, VaultRepository } from '@glife/domain/vault';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createLocalVault } from '../src/features/vault/data/localVault';
import { vaultLocalTables, vaultTables } from '../src/features/vault/data/schema';
import { createUploadOutcome, resendUnsent, restoreStash, stashUnsent, type VaultSender } from '../src/features/vault/data/unsent';
import type { CrudOp } from '../src/shared/lib/powersync/connector';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

const A = '11110000-0000-4000-8000-000000000001';
const B = '11110000-0000-4000-8000-000000000002';
const VAULT = '22220000-0000-4000-8000-000000000001';
const now = new Date('2026-12-31T15:00:00.000Z');
const version = (n: number, item = 'item-1', createdAt = `2026-12-31T12:00:0${n}.000Z`): NewVersion => ({ id: `v${n}`, vaultId: VAULT, itemId: item, sealed: `selado-${n}`, createdAt });
const put = (v: NewVersion): CrudOp[] => [
  { op: 'PUT', table: 'vault_items', id: v.itemId, opData: {} },
  { op: 'PUT', table: 'vault_versions', id: v.id, opData: {} },
];

let db: LocalDb;
let repo: VaultRepository;
beforeEach(async () => {
  db = await createSqliteLocalDb({ ...vaultTables, ...vaultLocalTables });
  repo = createLocalVault(db, A, () => now);
});
const count = async (table: string) => (await db.getAll(`SELECT id FROM ${table}`)).length;
/** O que a sincronização faz com uma linha que o servidor recusou: some do aparelho. */
const wipe = (table: string) => db.execute(`DELETE FROM ${table}`);
const shape = (items: SealedItem[]) => items.map((i) => [i.id, i.versions.map((v) => v.id), i.unsent]);

describe('cofre no aparelho', () => {
  it('cada edição é uma versão; a mais nova vem primeiro', async () => {
    await repo.addVersions([version(1)]);
    await repo.addVersions([version(2)]);
    expect(shape(await repo.items())).toEqual([['item-1', ['v2', 'v1'], true]]);
    expect(await count('vault_items')).toBe(1);
  });

  it('queda no meio não deixa meia versão', async () => {
    for (const broken of ['vault_items', 'vault_versions', 'vault_unsent']) {
      const failing: LocalDb = {
        ...db,
        writeTransaction: (fn) => db.writeTransaction((tx) => fn({ ...tx, execute: (sql, p) => (sql.includes(`INTO ${broken}`) ? Promise.reject(new Error('disco')) : tx.execute(sql, p)) })),
      };
      await expect(createLocalVault(failing, A).addVersions([version(1)])).rejects.toMatchObject({ code: 'unavailable' });
      expect([await count('vault_items'), await count('vault_versions'), await count('vault_unsent')]).toEqual([0, 0, 0]);
    }
  });

  it('várias versões entram todas ou nenhuma', async () => {
    await expect(repo.addVersions([version(1), { ...version(2), sealed: null as unknown as string }])).rejects.toMatchObject({ code: 'validation' });
    expect(await count('vault_versions')).toBe(0);
  });

  it('outro dono não vê nem mexe', async () => {
    await repo.addVersions([version(1)]);
    const other = createLocalVault(db, B, () => now);
    expect(await other.items()).toEqual([]);
    expect(await other.unsent()).toEqual([]);
    await other.trash(['item-1']);
    expect((await repo.items())[0]!.deletedAt).toBeNull();
  });

  it('lixeira, volta e exclusão de vez (só da lixeira)', async () => {
    await repo.addVersions([version(1), version(3, 'item-2')]);
    expect(await repo.purge(['item-1'])).toEqual([]);
    await repo.trash(['item-1', 'item-2']);
    expect((await repo.items()).every((i) => i.deletedAt === now.toISOString())).toBe(true);
    await repo.restore(['item-2']);
    expect(await repo.purge(['item-1', 'item-2'])).toEqual(['item-1']);
    expect(shape(await repo.items())).toEqual([['item-2', ['v3'], true]]);
    expect(await count('vault_versions')).toBe(1);
    expect(await count('vault_unsent')).toBe(1);
  });

  it('avisa a cada mudança e lê o registro do cofre', async () => {
    const seen: number[] = [];
    const off = repo.watchItems((items) => seen.push(items.length));
    await vi.waitFor(() => expect(seen).toContain(0));
    await repo.addVersions([version(1)]);
    await vi.waitFor(() => expect(seen).toContain(1));
    off();
    const vaults: unknown[] = [];
    const offVault = repo.watchVault((v) => vaults.push(v));
    await vi.waitFor(() => expect(vaults).toContain(null));
    await db.execute('INSERT INTO vaults (id, user_id, format, kdf, wrapped_master, wrapped_recovery, recovery_created_at, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)', [VAULT, A, '{"algo":"scrypt"}', 'm', 'r', 'x', 'x', 'x']);
    await vi.waitFor(() => expect(vaults.at(-1)).toMatchObject({ id: VAULT, format: 1, kdf: { algo: 'scrypt' }, wrapped_master: 'm' }));
    offVault();
  });
});

describe('versão que o servidor não aceitou', () => {
  it.each(['42501', '23503'])('recusa %s: continua legível, marcada, mesmo depois de a sincronização apagar a linha', async (code) => {
    await repo.addVersions([version(1)]);
    await createUploadOutcome(() => db).refused(put(version(1)), code);
    await wipe('vault_versions');
    await wipe('vault_items');
    const [item] = await repo.items();
    expect(item).toMatchObject({ id: 'item-1', deletedAt: null, unsent: true, versions: [{ id: 'v1', sealed: 'selado-1' }] });
    expect(await repo.unsent()).toMatchObject([{ id: 'v1', error: code }]);
  });

  it('aceita pelo servidor: a cópia sai; as de outra tabela ou exclusão não contam', async () => {
    await repo.addVersions([version(1), version(2)]);
    const outcome = createUploadOutcome(() => db);
    await outcome.accepted([{ op: 'PUT', table: 'notes', id: 'v2', opData: {} }, { op: 'DELETE', table: 'vault_versions', id: 'v2' }, ...put(version(1))]);
    expect((await repo.unsent()).map((u) => u.id)).toEqual(['v2']);
    expect(shape(await repo.items())).toEqual([['item-1', ['v2', 'v1'], true]]);
  });

  it('reenvio: aceita some da fila, recusada fica com o código, falta de rede para tudo', async () => {
    await repo.addVersions([version(1), version(2, 'item-2'), version(3, 'item-3')]);
    const sent: string[] = [];
    const sender = (fail: Record<string, unknown>): VaultSender => ({
      async send(v) {
        if (fail[v.id]) throw fail[v.id];
        sent.push(v.id);
      },
    });
    expect(await resendUnsent(repo, db, sender({ v2: { code: '42501' } }))).toBe(1);
    expect(sent).toEqual(['v1', 'v3']);
    expect(await repo.unsent()).toMatchObject([{ id: 'v2', error: '42501' }]);
    expect(await resendUnsent(repo, db, sender({ v2: new TypeError('Failed to fetch') }))).toBe(1);
    expect(await repo.unsent()).toMatchObject([{ id: 'v2', error: '42501' }]);
    expect(await resendUnsent(repo, db, sender({}))).toBe(0);
    expect(await repo.unsent()).toEqual([]);
  });

  it('recusada que sumiu do aparelho: depois de aceita, a cópia espera a linha voltar', async () => {
    await repo.addVersions([version(1)]);
    await wipe('vault_versions');
    const sender: VaultSender = { send: async () => undefined };
    expect(await resendUnsent(repo, db, sender)).toBe(0);
    expect(shape(await repo.items())).toEqual([['item-1', ['v1'], true]]);
    await db.execute('INSERT INTO vault_versions (id, user_id, item_id, sealed, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', ['v1', A, 'item-1', 'selado-1', version(1).createdAt, 'x']);
    await resendUnsent(repo, db, sender);
    expect(shape(await repo.items())).toEqual([['item-1', ['v1'], false]]);
  });

  it('sair da conta guarda as cópias cifradas e devolve ao entrar de novo, só para o mesmo dono', async () => {
    const box = new Map<string, string>();
    const storage = { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => void box.set(k, v), removeItem: async (k: string) => void box.delete(k) };
    await repo.addVersions([version(1)]);
    await stashUnsent(db, storage);
    for (const t of ['vault_unsent', 'vault_versions', 'vault_items']) await wipe(t);

    await restoreStash(db, storage, B);
    expect(await count('vault_unsent')).toBe(0);
    await restoreStash(db, storage, A);
    expect(shape(await repo.items())).toEqual([['item-1', ['v1'], true]]);
    expect(box.size).toBe(0);
    await restoreStash(db, storage, A);
    expect(await count('vault_unsent')).toBe(1);
  });

  it('sair duas vezes sem entrar não perde o que já estava guardado', async () => {
    const box = new Map<string, string>();
    const storage = { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => void box.set(k, v), removeItem: async (k: string) => void box.delete(k) };
    await repo.addVersions([version(1)]);
    await stashUnsent(db, storage);
    await wipe('vault_unsent');
    await stashUnsent(db, storage);
    await repo.addVersions([version(2)]);
    await stashUnsent(db, storage);
    await wipe('vault_unsent');
    await restoreStash(db, storage, A);
    expect((await repo.unsent()).map((u) => u.id).sort()).toEqual(['v1', 'v2']);
  });
});
