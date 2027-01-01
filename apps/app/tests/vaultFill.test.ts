// Preenchimento do Android: o que o app publica, recolhe e deixa ao sair.
import type { LocalDb } from '@glife/domain/core';
import { blankContent, type NewVersion, type VaultRecord, type VaultRepository } from '@glife/domain/vault';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFillSync, indexOf, leaveFill, mirrorOf, type FillDevice } from '../src/features/vault/data/fillSync';
import { createLocalVault } from '../src/features/vault/data/localVault';
import { vaultLocalTables, vaultTables } from '../src/features/vault/data/schema';

import { createSqliteLocalDb } from './support/sqliteLocalDb';

const USER = '11110000-0000-4000-8000-000000000001';
const VAULT = '22220000-0000-4000-8000-000000000001';
const record: VaultRecord = { id: VAULT, format: 1, kdf: null, wrapped_master: '', wrapped_recovery: '', recovery_created_at: '', updated_at: '2027-01-01T00:00:00.000Z' };
const version = (n: number, item = 'item-1', vaultId = VAULT): NewVersion => ({ id: `v${n}`, vaultId, itemId: item, sealed: `selado-${n}`, createdAt: `2027-01-01T12:00:0${n}.000Z` });

let db: LocalDb;
let repo: VaultRepository;
let queue: NewVersion[];
let log: string[];
let armed: string | null;
const device: FillDevice = {
  status: async () => ({ supported: true, vaultId: armed, valid: true, service: true, chrome: null, tile: true }),
  arm: async () => 'ok',
  forget: async () => void log.push('forget'),
  publishMirror: async (json) => void log.push(`mirror ${(JSON.parse(json) as { items: { version: string }[] }).items.map((i) => i.version).join()}`),
  publishIndex: async () => void log.push('index'),
  queued: async () => [...queue],
  ack: async (ids) => {
    log.push(`ack ${ids.join()}`);
    queue = queue.filter((v) => !ids.includes(v.id));
  },
  openSettings: async () => true,
  openChrome: async () => true,
  addTile: async () => true,
};
beforeEach(async () => {
  db = await createSqliteLocalDb({ ...vaultTables, ...vaultLocalTables });
  repo = createLocalVault(db, USER);
  queue = [];
  log = [];
  armed = VAULT;
});
const ids = async () => (await repo.items()).flatMap((i) => i.versions.map((v) => v.id)).sort();

describe('o que o preenchimento recebe', () => {
  it('espelho: a versão mais nova de cada item vivo, com data comparável', () => {
    const v = (id: string, createdAt: string) => ({ id, createdAt, sealed: id });
    const items = [
      { id: 'a', deletedAt: null, unsent: false, versions: [v('a2', '2027-01-01 12:00:00.5+00:00'), v('a1', '2026-01-01T00:00:00.000Z')] },
      { id: 'b', deletedAt: '2027-01-01T00:00:00.000Z', unsent: false, versions: [v('b1', '2026-01-01T00:00:00.000Z')] },
    ];
    expect(JSON.parse(mirrorOf(record, items))).toEqual({ vaultId: VAULT, writable: true, items: [{ id: 'a', version: 'a2', createdAt: '2027-01-01T12:00:00.500Z', sealed: 'a2' }] });
    expect(JSON.parse(mirrorOf({ ...record, format: 9 }, []))).toMatchObject({ writable: false });
  });

  it('índice: nunca leva senha, anotação nem nota segura', () => {
    const login = { ...blankContent('login', ''), name: 'Banco', username: 'eu', password: 'SEGREDO', notes: 'SEGREDO' };
    const text = indexOf([{ id: 'a', content: login }, { id: 'b', content: { ...blankContent('note', ''), name: 'SEGREDO' } }, { id: 'c', content: null }]);
    expect(JSON.parse(text)).toEqual([{ id: 'a', name: 'Banco', username: 'eu', sites: [], apps: [] }]);
    expect(text).not.toContain('SEGREDO');
  });

  it('desligado, ou ligado para outro cofre: nada é publicado', async () => {
    armed = null;
    await createFillSync(device, repo).publish(record, [], []);
    armed = 'outro';
    await createFillSync(device, repo).publish(record, [], []);
    expect(log).toEqual([]);
  });

  it('cofre trancado: atualiza só as linhas cifradas', async () => {
    await createFillSync(device, repo).publish(record, [], null);
    expect(log).toEqual(['mirror ']);
  });
});

describe('recolher o que nasceu fora do app', () => {
  it('grava, refaz o espelho e só então solta', async () => {
    queue = [version(1), version(2, 'item-2'), version(3, 'x', 'outro-cofre')];
    expect(await createFillSync(device, repo).collect(record)).toBe(2);
    expect(await ids()).toEqual(['v1', 'v2']);
    expect(log[0]).toMatch(/^mirror /);
    expect(log[1]).toBe('ack v1,v2');
    expect(queue.map((v) => v.id)).toEqual(['v3']);
  });

  it('o app fechou antes de confirmar: recolher de novo não duplica', async () => {
    queue = [version(1)];
    const sync = createFillSync({ ...device, ack: async () => Promise.reject(new Error('fechou')) }, repo);
    await expect(sync.collect(record)).rejects.toThrow();
    await createFillSync(device, repo).collect(record);
    expect(await ids()).toEqual(['v1']);
    expect((await repo.unsent()).length).toBe(1);
  });

  it('duas chamadas juntas: uma versão só', async () => {
    queue = [version(1)];
    const sync = createFillSync(device, repo);
    await Promise.all([sync.collect(record), sync.collect(record)]);
    expect(await ids()).toEqual(['v1']);
  });

  it('o banco recusou: a fila continua inteira', async () => {
    queue = [version(1)];
    const broken = { ...repo, addVersions: vi.fn().mockRejectedValue(new Error('disco')) };
    await expect(createFillSync(device, broken).collect(record)).rejects.toThrow();
    expect(queue).toHaveLength(1);
    expect(log).toEqual([]);
  });
});

describe('sair da conta', () => {
  it('a fila entra no banco antes de apagar; a de um cofre desconhecido fica', async () => {
    await db.execute('INSERT INTO vaults (id, user_id) VALUES (?, ?)', [VAULT, USER]);
    queue = [version(1), version(2, 'x', 'outro-cofre')];
    await leaveFill(db, device);
    expect((await repo.unsent()).map((v) => v.id)).toEqual(['v1']);
    expect(log).toEqual(['ack v1', 'forget']);
    expect(queue.map((v) => v.id)).toEqual(['v2']);
    await leaveFill(db, null);
  });

  it('se não der para gravar, não apaga nada', async () => {
    await db.execute('INSERT INTO vaults (id, user_id) VALUES (?, ?)', [VAULT, USER]);
    queue = [version(1)];
    await expect(leaveFill({ ...db, writeTransaction: () => Promise.reject(new Error('disco')) }, device)).rejects.toThrow();
    expect(log).toEqual([]);
  });
});
