import { blankContent, buildBackup, createKit, parseKit, sealItem, wrapWithKit, wrapWithMaster, type Kdf, type SealedItem, type VaultRecord } from '@glife/domain/vault';
import { scryptSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { testRestore } from '../src/features/vault/data/restoreTest';

const now = new Date('2026-12-31T12:00:00Z');
let n = 1;
const random = (size: number) => Uint8Array.from({ length: size }, () => (n = (n * 48271) % 2147483647) & 255);
const kdf: Kdf = async (password, salt, { N, r, p, dkLen }) => new Uint8Array(scryptSync(password, salt, dkLen, { N, r, p, maxmem: 2 ** 28 }));
const MASTER = 'farol manga neblina tambor';

async function vault() {
  const key = random(32);
  const kit = createKit(random);
  const code = parseKit(kit);
  if (!code.ok) throw new Error('kit');
  const m = await wrapWithMaster(key, MASTER, 'v1', { kdf, random });
  const record: VaultRecord = { id: 'v1', format: 1, kdf: m.kdf, wrapped_master: m.wrapped, wrapped_recovery: wrapWithKit(key, code.code, 'v1', random), recovery_created_at: now.toISOString(), updated_at: now.toISOString() };
  const item = (id: string): SealedItem => ({
    id,
    deletedAt: null,
    unsent: false,
    versions: [{ id: `${id}-1`, createdAt: now.toISOString(), sealed: sealItem(key, { vaultId: 'v1', itemId: id, versionId: `${id}-1` }, { ...blankContent('login', now.toISOString()), name: id }, random) }],
  });
  return { record, kit, items: [item('a'), item('b')] };
}

describe('teste de restauração', () => {
  it('abre com a senha-mestra ou o kit e diz que está em ordem', async () => {
    const { record, kit, items } = await vault();
    const text = buildBackup(record, items, now);
    for (const secret of [{ master: MASTER }, { kit }]) {
      const r = await testRestore({ text, secret, kdf, vaultId: 'v1', items });
      expect(r).toEqual({ tone: 'success', title: 'Backup em ordem', text: '2 de 2 itens abriram e batem com o cofre. Nada foi alterado.', proven: true });
    }
  });

  it('mudança depois do backup não é defeito, e o texto diz quantas', async () => {
    const { record, items } = await vault();
    const r = await testRestore({ text: buildBackup(record, items.slice(0, 1), now), secret: { master: MASTER }, kdf, vaultId: 'v1', items });
    expect(r).toMatchObject({ tone: 'success', proven: true });
    expect(r.text).toContain('1 mudou depois dele');
  });

  it('item que não abre reprova o backup', async () => {
    const { record, items } = await vault();
    const broken = items.map((i) => (i.id === 'b' ? { ...i, versions: [{ ...i.versions[0]!, sealed: items[0]!.versions[0]!.sealed }] } : i));
    const r = await testRestore({ text: buildBackup(record, broken, now), secret: { master: MASTER }, kdf, vaultId: 'v1', items });
    expect(r).toMatchObject({ tone: 'danger', proven: false });
    expect(r.text).toContain('1 de 2');
  });

  it('segredo errado, arquivo de outro tipo, cortado ou de outro cofre', async () => {
    const { record, items } = await vault();
    const text = buildBackup(record, items, now);
    const run = (over: object) => testRestore({ text, secret: { master: MASTER }, kdf, vaultId: 'v1', items, ...over });
    expect((await run({ secret: { master: 'outra frase qualquer' } })).title).toBe('Não abriu');
    expect((await run({ text: 'oi' })).title).toBe('Este arquivo não é um backup do cofre');
    expect((await run({ text: text.slice(0, 200) })).title).toBe('O arquivo está incompleto');
    expect((await run({ vaultId: 'v2' })).title).toBe('É o backup de outro cofre');
  });
});
