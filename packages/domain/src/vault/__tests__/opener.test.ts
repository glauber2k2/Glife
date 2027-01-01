// A página tools/abrir-cofre abre o backup sem o Glife: outra conta, feita à parte, sobre os mesmos vetores.
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';

import v from './vectors.json' with { type: 'json' };

interface Opened {
  key: Uint8Array;
}
interface Shown {
  items: { deleted: boolean; versions: { content: typeof v.content }[] }[];
  damaged: number;
}
interface Opener {
  open(text: string, secret: { master: string } | { kit: string }): Promise<Opened & Shown>;
}

const html = readFileSync(new URL('../../../../../tools/abrir-cofre/abrir-cofre.html', import.meta.url), 'utf8');
const inside = (tag: string) => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(html)![1]!;
const backup = {
  type: 'glifecofre',
  format: 1,
  createdAt: '2026-12-31T12:00:00.000Z',
  vault: { id: v.ids.vaultId, format: 1, kdf: v.kdf, wrapped_master: v.wrappedMaster, wrapped_recovery: v.wrappedKit, recovery_created_at: '2026-12-31T12:00:00.000Z' },
  items: [{ id: v.ids.itemId, deletedAt: null as string | null, versions: [{ id: v.ids.versionId, createdAt: '2026-12-31T12:00:00.000Z', sealed: v.sealed }] }],
};
const text = JSON.stringify(backup);

let opener: Opener;
beforeAll(() => {
  const scope: Record<string, unknown> = { crypto: webcrypto, TextEncoder, TextDecoder, atob, btoa, setTimeout };
  runInNewContext(inside('script'), scope);
  opener = scope.abrirCofre as Opener;
});

describe('abrir-cofre.html', () => {
  it('abre com a senha-mestra, também digitada com acento separado e espaço sobrando', async () => {
    const r = await opener.open(text, { master: `  ${v.master.normalize('NFD').replace(' ', '  ')} ` });
    expect(r.items[0]!.versions[0]!.content).toEqual(v.content);
    expect(r.damaged).toBe(0);
  }, 30_000);

  it('abre com o kit, também em minúsculas e com as letras parecidas', async () => {
    const typed = v.kit.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l');
    expect((await opener.open(text, { kit: typed })).items[0]!.versions[0]!.content).toEqual(v.content);
  });

  it('segredo errado e arquivo estranho dizem o motivo certo', async () => {
    const wrongKit = v.kit.slice(0, -1) + (v.kit.endsWith('A') ? 'B' : 'A');
    await expect(opener.open(text, { kit: wrongKit })).rejects.toThrow('kit_typo');
    await expect(opener.open(text, { kit: 'ABCD' })).rejects.toThrow('kit_typo');
    await expect(opener.open('{"oi":1}', { kit: v.kit })).rejects.toThrow('not_backup');
    await expect(opener.open(text.slice(0, 300), { kit: v.kit })).rejects.toThrow('damaged');
    await expect(opener.open(JSON.stringify({ ...backup, format: 2 }), { kit: v.kit })).rejects.toThrow('newer');
    await expect(opener.open(JSON.stringify({ ...backup, vault: { ...backup.vault, wrapped_recovery: v.wrappedMaster } }), { kit: v.kit })).rejects.toThrow('wrong_secret');
    await expect(opener.open(JSON.stringify({ ...backup, vault: { ...backup.vault, kdf: { ...v.kdf, N: 2 ** 30 } } }), { master: v.master })).rejects.toThrow('damaged');
  });

  it('senha-mestra errada não abre', async () => {
    await expect(opener.open(text, { master: 'outra senha qualquer' })).rejects.toThrow('wrong_secret');
  }, 30_000);

  it('item danificado é contado e não impede os outros', async () => {
    const broken = { ...backup.items[0]!, id: v.ids.versionId };
    const r = await opener.open(JSON.stringify({ ...backup, items: [broken, { ...backup.items[0]!, deletedAt: '2026-12-31 12:00:00+00' }] }), { kit: v.kit });
    expect(r.damaged).toBe(1);
    expect(r.items).toHaveLength(1);
    expect(r.items[0]!.deleted).toBe(true);
  });

  it('a página não pode conversar com ninguém e só roda o próprio código', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)![1]!;
    const hash = (code: string) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
    expect(csp).toBe(`default-src 'none'; script-src ${hash(inside('script'))}; style-src ${hash(inside('style'))}; base-uri 'none'; form-action 'none'`);
    expect(html).not.toMatch(/https?:|innerHTML|\son\w+=|style="/);
  });
});
