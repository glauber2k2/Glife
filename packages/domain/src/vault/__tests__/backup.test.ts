import { describe, expect, it } from 'vitest';

import { buildBackup, checkBackup, isBackupStale, openBackup, readBackup, trashDue, type SealedItem, type VaultRecord } from '../index.ts';
import { scrypt } from '@noble/hashes/scrypt.js';
import v from './vectors.json' with { type: 'json' };

const kdf = async (p: Uint8Array, s: Uint8Array, o: { N: number; r: number; p: number; dkLen: number }) => scrypt(p, s, o);
const record: VaultRecord = {
  id: v.ids.vaultId,
  format: 1,
  kdf: v.kdf,
  wrapped_master: v.wrappedMaster,
  wrapped_recovery: v.wrappedKit,
  recovery_created_at: '2026-12-31T12:00:00.000Z',
  updated_at: '2026-12-31T12:00:00.000Z',
};
const item: SealedItem = { id: v.ids.itemId, deletedAt: null, unsent: false, versions: [{ id: v.ids.versionId, sealed: v.sealed, createdAt: '2026-12-31T12:00:00.000Z' }] };
const now = new Date('2026-12-31T20:00:00.000Z');

describe('backup do cofre', () => {
  it('abre só com o arquivo, pelo kit e pela senha-mestra', async () => {
    const backup = readBackup(buildBackup(record, [item], now));
    for (const secret of [{ kit: v.kit }, { master: v.master }]) {
      const key = await openBackup(backup, secret, kdf);
      expect(checkBackup(backup, key, [item])).toEqual({ total: 1, unreadable: [], missing: [], different: [], extra: [] });
    }
  });

  it('segredo errado não abre', async () => {
    const backup = readBackup(buildBackup(record, [item], now));
    await expect(openBackup(backup, { master: 'outra frase bem comprida' }, kdf)).rejects.toThrow();
    await expect(openBackup(backup, { kit: 'ABCD' }, kdf)).rejects.toThrow();
  });

  it('recusa arquivo cortado, de outro tipo ou de versão mais nova', () => {
    const text = buildBackup(record, [item], now);
    expect(() => readBackup(text.slice(0, -20))).toThrow('damaged');
    expect(() => readBackup('{"a":1}')).toThrow('not_backup');
    expect(() => readBackup(JSON.stringify({ ...JSON.parse(text), format: 2 }))).toThrow('newer');
    expect(() => readBackup(JSON.stringify({ ...JSON.parse(text), items: [{ id: 1 }] }))).toThrow('damaged');
  });

  it('mostra o que foi alterado, o que falta e o que sobra', async () => {
    const other: SealedItem = { ...item, id: 'novo', versions: [{ id: 'v9', sealed: 'x', createdAt: '2027-01-01T00:00:00.000Z' }] };
    const raw = JSON.parse(buildBackup(record, [item], now));
    raw.items[0].versions[0].sealed = `${v.sealed.slice(0, 40)}A${v.sealed.slice(41)}`;
    raw.items.push({ ...raw.items[0], id: 'sumiu' });
    const backup = readBackup(JSON.stringify(raw));
    const key = await openBackup(backup, { kit: v.kit }, kdf);
    const r = checkBackup(backup, key, [item, other]);
    expect(r).toEqual({ total: 2, unreadable: [item.id, 'sumiu'], missing: ['novo'], different: [item.id], extra: ['sumiu'] });
  });

  it('lixeira só se limpa com mais de 30 dias e backup em dia', () => {
    const old: SealedItem = { ...item, id: 'velho', deletedAt: '2026-11-20 10:00:00+00' };
    const recent: SealedItem = { ...item, id: 'novo', deletedAt: '2026-12-20T10:00:00.000Z' };
    const day = '2026-12-30T10:00:00.000Z';
    expect(trashDue([item, old, recent], day, now)).toEqual(['velho']);
    expect(trashDue([old], null, now)).toEqual([]);
    expect(trashDue([old], '2026-12-20T10:00:00.000Z', now)).toEqual([]);
    expect(isBackupStale('2026-12-25T10:00:00.000Z', now)).toBe(false);
  });
});
