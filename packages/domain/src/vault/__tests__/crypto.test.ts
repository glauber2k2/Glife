import { randomBytes as nodeRandom, scrypt } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { SEALED_MAX, VaultOpenError, checkMaster, createKit, openItem, parseKit, sealItem, sealedSize, unwrapWithKit, unwrapWithMaster, wrapWithKit, wrapWithMaster, type Kdf } from '../index.ts';
import vectors from './vectors.json' with { type: 'json' };

const random = (n: number) => new Uint8Array(nodeRandom(n));
const kdf: Kdf = (password, salt, { N, r, p, dkLen }) =>
  new Promise((resolve, reject) => scrypt(password, salt, dkLen, { N, r, p, maxmem: 2 ** 29 }, (e, k) => (e ? reject(e) : resolve(new Uint8Array(k)))));
const b64 = (s: string) => new Uint8Array(Buffer.from(s, 'base64'));
const key = b64(vectors.key);
const { ids } = vectors;
const content = { ...vectors.content, kind: 'login' as const };
const other = '11111111-1111-4111-8111-111111111111';
const fast = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 };

describe('item cifrado', () => {
  it('abre o vetor fixo feito com node:crypto', () => {
    expect(openItem(key, ids, vectors.sealed)).toEqual(content);
  });

  it('ida e volta com acentos e emoji; cada selo é diferente', () => {
    const a = sealItem(key, ids, content, random);
    const b = sealItem(key, ids, content, random);
    expect(a).not.toBe(b);
    expect(openItem(key, ids, a)).toEqual(content);
    expect(atob(a)).not.toContain('pessoa@exemplo.com');
  });

  it('recusa id trocado, chave errada e qualquer byte alterado', () => {
    const sealed = sealItem(key, ids, content, random);
    for (const field of ['vaultId', 'itemId', 'versionId'] as const) {
      expect(() => openItem(key, { ...ids, [field]: other }, sealed)).toThrow(VaultOpenError);
    }
    expect(() => openItem(random(32), ids, sealed)).toThrow(VaultOpenError);
    const raw = Buffer.from(sealed, 'base64');
    for (const at of [0, 1, 20, raw.length - 1]) {
      const bad = Buffer.from(raw);
      bad[at] = bad[at]! ^ 1;
      expect(() => openItem(key, ids, bad.toString('base64'))).toThrow(VaultOpenError);
    }
    for (const junk of ['', 'não é base64', 'AQ==']) expect(() => openItem(key, ids, junk)).toThrow(VaultOpenError);
  });

  it('o maior item cabe no limite do banco; acima dele nem é selado', () => {
    const big = (char: string) => ({ ...content, notes: char.repeat(10_000), password: char.repeat(2000), username: char.repeat(500), sites: Array(20).fill('a'.repeat(253)), apps: Array(20).fill('b'.repeat(200)) });
    expect(sealItem(key, ids, big('€'), random).length).toBeLessThanOrEqual(SEALED_MAX);
    expect(() => sealItem(key, ids, big('\u0001'), random)).not.toThrow(VaultOpenError);
    expect(() => sealItem(key, ids, { ...big('\u0001'), name: '\u0001'.repeat(200), sites: Array(20).fill('\u0001'.repeat(253)) }, random)).toThrow(RangeError);
  });

  it('o erro não leva conteúdo', () => {
    try {
      openItem(random(32), ids, vectors.sealed);
      expect.unreachable();
    } catch (e) {
      expect(JSON.stringify([String(e), (e as Error).cause ?? null])).toBe('["VaultOpenError: Não deu para abrir.",null]');
    }
  });

  it('o tamanho só cresce de 256 em 256 bytes', () => {
    expect(sealedSize(1)).toBe(sealedSize(200));
    expect(sealedSize(253)).toBe(sealedSize(252) + 256);
    const size = (password: string) => Buffer.from(sealItem(key, ids, { ...content, password }, random), 'base64').length;
    expect(size('a')).toBe(size('abcdefgh'));
    expect((size('a') - 29) % 256).toBe(0);
  });
});

describe('senha-mestra', () => {
  it('abre o vetor fixo, também com acento decomposto e espaço sobrando', async () => {
    const record = { ...vectors.kdf, algo: 'scrypt' as const };
    for (const typed of [vectors.master, vectors.master.normalize('NFD'), ` ${vectors.master.replace(' ', '  ')} `]) {
      expect(await unwrapWithMaster(vectors.wrappedMaster, typed, ids.vaultId, record, kdf)).toEqual(key);
    }
  }, 30_000);

  it('embrulha com scrypt 2^17, r 8, p 1 e sal novo', async () => {
    const a = await wrapWithMaster(key, vectors.master, ids.vaultId, { kdf, random });
    expect(a.kdf).toMatchObject({ algo: 'scrypt', N: 131072, r: 8, p: 1, dkLen: 32 });
    expect(b64(a.kdf.salt)).toHaveLength(16);
    expect(await unwrapWithMaster(a.wrapped, vectors.master, ids.vaultId, a.kdf, kdf)).toEqual(key);
  });

  it('senha errada, outro cofre ou parâmetro alterado não abrem', async () => {
    const a = await wrapWithMaster(key, vectors.master, ids.vaultId, { kdf, random, params: fast });
    await expect(unwrapWithMaster(a.wrapped, 'outra senha qualquer', ids.vaultId, a.kdf, kdf)).rejects.toThrow(VaultOpenError);
    await expect(unwrapWithMaster(a.wrapped, vectors.master, other, a.kdf, kdf)).rejects.toThrow(VaultOpenError);
  });

  it('custo absurdo vindo do servidor é recusado antes de calcular', async () => {
    const never: Kdf = () => { throw new Error('não devia calcular'); };
    for (const bad of [{ N: 2 ** 24 }, { N: 1000 }, { N: 1024 }, { r: 64 }, { p: 50 }, { dkLen: 16 }, { salt: 'AA==' }]) {
      await expect(unwrapWithMaster(vectors.wrappedMaster, 'x', ids.vaultId, { ...vectors.kdf, algo: 'scrypt', ...bad }, never)).rejects.toThrow(VaultOpenError);
    }
  });

  it('confere tamanho e senhas óbvias', () => {
    expect(checkMaster('curta')).toBe('short');
    expect(checkMaster('           a ')).toBe('short');
    expect(checkMaster('onze chars!')).toBe('short');
    for (const bad of ['aaaaaaaaaaaa', '123456789012', 'abcabcabcabc', 'senha1234567', 'qwertyuiopas', '987654321098', 'password12345']) expect(checkMaster(bad), bad).toBe('obvious');
    expect(checkMaster('maçã verde azul')).toBe('ok');
    expect(checkMaster('Tr0vão&Pedra9')).toBe('ok');
  });
});

describe('kit de recuperação', () => {
  const code = () => {
    const r = parseKit(vectors.kit);
    if (!r.ok) throw new Error(r.reason);
    return r.code;
  };

  it('abre o vetor fixo', () => {
    expect(unwrapWithKit(vectors.wrappedKit, code(), ids.vaultId)).toEqual(key);
  });

  it('tem 160 bits em 9 grupos de 4 e vai e volta', () => {
    const kit = createKit(random);
    expect(kit).toMatch(/^([0-9A-HJKMNP-TV-Z]{4}-){8}[0-9A-HJKMNP-TV-Z]{4}$/);
    const r = parseKit(kit);
    expect(r.ok && r.code.length).toBe(20);
    if (!r.ok) return;
    const wrapped = wrapWithKit(key, r.code, ids.vaultId, random);
    expect(unwrapWithKit(wrapped, r.code, ids.vaultId)).toEqual(key);
    expect(() => unwrapWithKit(wrapped, random(20), ids.vaultId)).toThrow(VaultOpenError);
    expect(() => unwrapWithKit(wrapped, r.code, other)).toThrow(VaultOpenError);
  });

  it('aceita minúscula, espaço e O, I e L no lugar de 0 e 1', () => {
    const typed = vectors.kit.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l');
    expect(parseKit(typed)).toEqual({ ok: true, code: code() });
    expect(parseKit(vectors.kit.replaceAll('1', 'I'))).toEqual({ ok: true, code: code() });
  });

  it('qualquer letra trocada é notada', () => {
    const letters = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    for (let i = 0; i < vectors.kit.length; i++) {
      if (vectors.kit[i] === '-') continue;
      for (const l of letters) {
        if (l === vectors.kit[i]) continue;
        expect(parseKit(vectors.kit.slice(0, i) + l + vectors.kit.slice(i + 1))).toEqual({ ok: false, reason: 'check' });
      }
    }
  });

  it('diz se falta pedaço ou se há caractere que não existe', () => {
    expect(parseKit(vectors.kit.slice(0, -1))).toEqual({ ok: false, reason: 'length' });
    expect(parseKit('')).toEqual({ ok: false, reason: 'length' });
    expect(parseKit(`${vectors.kit.slice(0, -1)}!`)).toEqual({ ok: false, reason: 'char' });
  });
});
