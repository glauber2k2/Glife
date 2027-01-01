import type { VaultRecord } from '@glife/domain/vault';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createAttemptStore } from '../src/features/vault/data/attemptStore';
import { createIdleLock } from '../src/features/vault/data/idleLock';
import { createRemoteVault, createVaultSender, type VaultTable } from '../src/features/vault/data/remoteVault';
import { createDeviceKey } from '../src/features/vault/data/vaultKeysCore';

const key = Uint8Array.from({ length: 32 }, (_, i) => i);
const VAULT = '22220000-0000-4000-8000-000000000001';

describe('chave do cofre presa à digital', () => {
  const box = new Map<string, string>();
  const backend = {
    strong: true,
    fail: null as Error | null,
    hasStrongBiometrics: async () => backend.strong,
    setSecret: async (k: string, v: string) => {
      if (backend.fail) throw backend.fail;
      box.set(k, v);
    },
    getSecret: async (k: string) => {
      if (backend.fail) throw backend.fail;
      return box.get(k) ?? null;
    },
    deleteSecret: async (k: string) => void box.delete(k),
    setMark: async (k: string, v: string) => void box.set(k, v),
    getMark: async (k: string) => box.get(k) ?? null,
    deleteMark: async (k: string) => void box.delete(k),
  };
  const device = createDeviceKey(backend, (fn) => fn());
  beforeEach(() => {
    box.clear();
    backend.strong = true;
    backend.fail = null;
  });

  it('guarda e devolve a mesma chave, só para o mesmo cofre', async () => {
    expect(await device.armed()).toBe(false);
    expect(await device.save(VAULT, key)).toBe('ok');
    expect(await device.armed()).toBe(true);
    expect(await device.read(VAULT)).toEqual({ outcome: 'ok', key });
    expect(await device.read('outro')).toEqual({ outcome: 'changed' });
  });

  it('digital nova (o sistema devolve vazio), sem biometria, cancelou e erro', async () => {
    await device.save(VAULT, key);
    for (const k of [...box.keys()].filter((k) => k.includes('key'))) box.delete(k);
    expect(await device.read(VAULT)).toEqual({ outcome: 'changed' });
    backend.fail = new Error('User canceled the authentication');
    expect(await device.read(VAULT)).toEqual({ outcome: 'cancel' });
    expect(await device.save(VAULT, key)).toBe('cancel');
    backend.fail = new Error('keystore');
    expect(await device.read(VAULT)).toEqual({ outcome: 'error' });
    backend.strong = false;
    expect(await device.read(VAULT)).toEqual({ outcome: 'unavailable' });
    expect(await device.save(VAULT, key)).toBe('unavailable');
  });

  it('conteúdo estragado nunca vira chave', async () => {
    await device.save(VAULT, key);
    for (const k of box.keys()) if (k.includes('key')) box.set(k, 'lixo');
    expect(await device.read(VAULT)).toEqual({ outcome: 'changed' });
  });

  it('esquecer apaga tudo', async () => {
    await device.save(VAULT, key);
    await device.forget();
    expect(box.size).toBe(0);
  });
});

describe('cofre no servidor', () => {
  const record: VaultRecord = { id: VAULT, format: 1, kdf: { algo: 'scrypt' }, wrapped_master: 'm', wrapped_recovery: 'r', recovery_created_at: 'x', updated_at: '2026-12-31T12:00:00.123456+00:00' };
  const calls: unknown[][] = [];
  let answer: { data?: unknown; error?: unknown } = {};
  const reply = () => Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null });
  const table = (name: string): VaultTable => ({
    alive: () => (calls.push(['alive', name]), reply()),
    insert: (row) => (calls.push(['insert', name, row]), reply()),
    updateIf: (id, updatedAt, patch) => (calls.push(['updateIf', name, id, updatedAt, patch]), reply()),
    upsert: (row, ignore) => (calls.push(['upsert', name, row, ignore]), reply()),
  });
  beforeEach(() => {
    calls.length = 0;
    answer = {};
  });
  const remote = createRemoteVault(table, 'u1');

  it('lê, cria e troca', async () => {
    expect(await remote.fetch()).toBeNull();
    answer = { data: record };
    expect(await remote.fetch()).toEqual(record);
    expect(await remote.create(record)).toEqual(record);
    expect(calls.at(-1)![2]).toMatchObject({ id: VAULT, user_id: 'u1', format: 1, wrapped_master: 'm' });
    expect(calls.at(-1)![2]).not.toHaveProperty('updated_at');
    await remote.rewrap(record, { wrapped_recovery: 'novo' });
    expect(calls.at(-1)).toEqual(['updateIf', 'vaults', VAULT, record.updated_at, { wrapped_recovery: 'novo' }]);
  });

  it('já existe: null; outro erro: lança', async () => {
    answer = { error: { code: '23505' } };
    expect(await remote.create(record)).toBeNull();
    answer = { error: { code: '42501' } };
    await expect(remote.create(record)).rejects.toMatchObject({ code: '42501' });
    await expect(remote.fetch()).rejects.toMatchObject({ code: '42501' });
    answer = {};
    expect(await remote.rewrap(record, {})).toBeNull();
    // Recusa é resposta do servidor; sem rede ou servidor fora do ar, não.
    expect(remote.refused({ code: '23514' })).toBe(true);
    expect(remote.refused({ code: '42501' })).toBe(true);
    for (const e of [new TypeError('Network request failed'), { code: '' }, { code: '57014' }, null]) expect(remote.refused(e)).toBe(false);
  });

  it('reenvio: o item sem mexer no que existe, depois a versão', async () => {
    await createVaultSender(table, 'u1').send({ id: 'v1', vaultId: VAULT, itemId: 'i1', sealed: 's', createdAt: 'c', error: null });
    expect(calls).toEqual([
      ['upsert', 'vault_items', { id: 'i1', user_id: 'u1', vault_id: VAULT }, true],
      ['upsert', 'vault_versions', { id: 'v1', user_id: 'u1', item_id: 'i1', sealed: 's', created_at: 'c' }, false],
    ]);
    answer = { error: { code: '42501' } };
    await expect(createVaultSender(table, 'u1').send({ id: 'v1', vaultId: VAULT, itemId: 'i1', sealed: 's', createdAt: 'c', error: null })).rejects.toMatchObject({ code: '42501' });
  });
});

describe('tentativas', () => {
  it('guarda por dono; conteúdo estragado vira zero', async () => {
    const box = new Map<string, string>();
    const storage = { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => void box.set(k, v) };
    const zero = { failures: 0, blockedUntil: null, masterAt: null };
    const a = createAttemptStore(storage, 'u1');
    expect(await a.load()).toEqual(zero);
    await a.save({ failures: 5, blockedUntil: 10, masterAt: 3 });
    expect(await a.load()).toEqual({ failures: 5, blockedUntil: 10, masterAt: 3 });
    expect(await createAttemptStore(storage, 'u2').load()).toEqual(zero);
    for (const k of box.keys()) box.set(k, '{"failures":"x"}');
    expect(await a.load()).toEqual(zero);
  });
});

describe('trancar por tempo parado', () => {
  it('conta do último toque; em segundo plano confere ao voltar', () => {
    vi.useFakeTimers();
    try {
      const lock = vi.fn();
      const idle = createIdleLock(lock);
      idle.start(300_000);
      vi.advanceTimersByTime(299_000);
      idle.touch();
      vi.advanceTimersByTime(299_000);
      expect(lock).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(lock).toHaveBeenCalledOnce();

      // O Android congela os timers com o app fora da tela: vale o relógio.
      idle.start(60_000);
      vi.setSystemTime(Date.now() + 61_000);
      idle.check();
      expect(lock).toHaveBeenCalledTimes(2);

      idle.start(60_000);
      idle.stop();
      vi.advanceTimersByTime(120_000);
      idle.check();
      idle.touch();
      expect(lock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
