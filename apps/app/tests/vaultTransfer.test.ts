// Importar e exportar: o arquivo do próprio Glife, os textos e o arquivo salvo conferido.
import { blankContent, buildBackup, createKit, parseKit, sealItem, wrapWithKit, wrapWithMaster, type ImportRow, type Kdf, type VaultRecord } from '@glife/domain/vault';
import { scryptSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { importProblemText, leftText, needsSecret, openImport } from '../src/features/vault/data/importFile';
import { saveChecked } from '../src/features/vault/data/exportFile';

const now = new Date('2027-01-01T12:00:00Z');
let n = 1;
const random = (size: number) => Uint8Array.from({ length: size }, () => (n = (n * 48271) % 2147483647) & 255);
const kdf: Kdf = async (password, salt, { N, r, p, dkLen }) => new Uint8Array(scryptSync(password, salt, dkLen, { N, r, p, maxmem: 2 ** 28 }));
const pbkdf2 = async () => new Uint8Array(32);
const MASTER = 'farol manga neblina tambor';
const open = (text: string, secret = '') => openImport({ text, secret, kdf, pbkdf2, now });

async function backup() {
  const key = random(32);
  const kit = createKit(random);
  const code = parseKit(kit);
  if (!code.ok) throw new Error('kit');
  const m = await wrapWithMaster(key, MASTER, 'v1', { kdf, random });
  const record: VaultRecord = { id: 'v1', format: 1, kdf: m.kdf, wrapped_master: m.wrapped, wrapped_recovery: wrapWithKit(key, code.code, 'v1', random), recovery_created_at: now.toISOString(), updated_at: now.toISOString() };
  const version = (id: string, v: string, name: string) => ({ id: v, createdAt: now.toISOString(), sealed: sealItem(key, { vaultId: 'v1', itemId: id, versionId: v }, { ...blankContent('login', now.toISOString()), name, password: 's' }, random) });
  const text = buildBackup(
    record,
    [
      { id: 'a', deletedAt: null, unsent: false, versions: [version('a', 'a2', 'Nova'), version('a', 'a1', 'Velha')] },
      { id: 'b', deletedAt: now.toISOString(), unsent: false, versions: [version('b', 'b1', 'Na lixeira')] },
      { id: 'c', deletedAt: null, unsent: false, versions: [{ ...version('c', 'c1', 'x'), id: 'c9' }] },
    ],
    now,
  );
  return { text, kit };
}

describe('importar', () => {
  it('arquivo cifrado do Glife abre com a senha-mestra ou o kit: versão atual, sem a lixeira, contando o que não abriu', async () => {
    const { text, kit } = await backup();
    expect(needsSecret(text)).toBe('backup');
    for (const secret of [MASTER, kit]) {
      const found = await open(text, secret);
      expect(found.items.map((i) => i.name)).toEqual(['Nova']);
      expect(found.broken).toBe(1);
    }
    await expect(open(text, 'outra frase')).rejects.toMatchObject({ problem: 'password' });
    await expect(open(text.slice(0, 300), MASTER)).rejects.toMatchObject({ problem: 'damaged' });
  });

  it('CSV não pede senha; arquivo estranho é recusado', async () => {
    const csv = 'name,url,username,password\nA,a.example,ana,s';
    expect(needsSecret(csv)).toBeNull();
    expect((await open(csv)).items).toHaveLength(1);
    await expect(open('oi')).rejects.toMatchObject({ problem: 'unknown' });
  });

  it('textos: cada problema tem saída, e o que ficou de fora é dito', () => {
    expect(importProblemText('password', 'spass')).toContain('Samsung');
    expect(importProblemText('unknown', null)).toContain('CSV');
    const row = (state: ImportRow['state']): ImportRow => ({ state, content: blankContent('login', '') });
    expect(leftText({ left: 0, noPassword: 0, broken: 0 }, [row('new')])).toEqual([]);
    expect(leftText({ left: 2, noPassword: 1, broken: 1 }, [row('same'), row('same')])).toEqual([
      '2 já estão no cofre, iguais',
      '2 cartões, endereços ou chaves de acesso não vêm',
      '1 conta sem senha salva não vem',
      '1 linha não deu para ler',
    ]);
  });
});

describe('exportar', () => {
  const files = (read: string) => {
    const calls: string[] = [];
    return { calls, pick: async () => 'u', persisted: async () => true, release: async () => void calls.push('solta'), write: async (_: string, t: string) => void calls.push(`grava ${t}`), read: async () => read };
  };
  it('só diz que salvou depois de reler, e solta o arquivo', async () => {
    const good = files('abc');
    expect(await saveChecked(good, 'n', 'abc')).toBe('ok');
    expect(good.calls).toEqual(['grava abc', 'solta']);
    const bad = files('ab');
    expect(await saveChecked(bad, 'n', 'abc')).toBe('failed');
    expect(bad.calls).toContain('solta');
    expect(await saveChecked({ ...good, pick: async () => null }, 'n', 'abc')).toBe('cancel');
  });
});
