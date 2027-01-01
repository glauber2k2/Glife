// Os caminhos até a chave do cofre: senha-mestra (scrypt) e kit (HKDF). Cada um guarda a mesma chave embrulhada.
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { z } from 'zod';

import { VaultOpenError, fromBase64, toBase64, utf8, type RandomBytes, type VaultKey } from './bytes.ts';
import { masterBytes } from './master.ts';
import { context, seal, unseal } from './seal.ts';

export const VAULT_KEY_BYTES = 32;
const SALT_BYTES = 16;

export interface KdfParams {
  N: number;
  r: number;
  p: number;
  dkLen: number;
}

/** scrypt: nativo no Android, JS no site. */
export type Kdf = (password: Uint8Array, salt: Uint8Array, params: KdfParams) => Promise<Uint8Array>;

/** 2^17 × 8 ≈ 128 MB de memória por tentativa: caro para quem tentar adivinhar. */
export const MASTER_KDF: KdfParams = { N: 2 ** 17, r: 8, p: 1, dkLen: VAULT_KEY_BYTES };

/** Os limites barram um registro adulterado que travaria o aparelho. */
export const kdfRecordSchema = z.object({
  algo: z.literal('scrypt'),
  N: z.number().int().min(2 ** 15).max(2 ** 20).refine((n) => Number.isInteger(Math.log2(n))),
  r: z.number().int().min(8).max(16),
  p: z.number().int().min(1).max(4),
  dkLen: z.literal(VAULT_KEY_BYTES),
  salt: z.string().length(24),
});
export type KdfRecord = z.infer<typeof kdfRecordSchema>;

const masterContext = (vaultId: string, k: KdfRecord) => context('master', vaultId, k.N, k.r, k.p, k.salt);

export async function wrapWithMaster(
  key: VaultKey,
  password: string,
  vaultId: string,
  { kdf, random, params = MASTER_KDF }: { kdf: Kdf; random: RandomBytes; params?: KdfParams },
): Promise<{ kdf: KdfRecord; wrapped: string }> {
  const salt = random(SALT_BYTES);
  const record = kdfRecordSchema.parse({ algo: 'scrypt', ...params, salt: toBase64(salt) });
  const wrapping = await kdf(masterBytes(password), salt, params);
  return { kdf: record, wrapped: seal(wrapping, masterContext(vaultId, record), key, random) };
}

export async function unwrapWithMaster(wrapped: string, password: string, vaultId: string, record: unknown, kdf: Kdf): Promise<VaultKey> {
  const parsed = kdfRecordSchema.safeParse(record);
  if (!parsed.success) throw new VaultOpenError();
  const { N, r, p, dkLen, salt } = parsed.data;
  let saltBytes: Uint8Array;
  try {
    saltBytes = fromBase64(salt);
  } catch {
    throw new VaultOpenError();
  }
  const wrapping = await kdf(masterBytes(password), saltBytes, { N, r, p, dkLen });
  return vaultKey(unseal(wrapping, masterContext(vaultId, parsed.data), wrapped));
}

// O código do kit já tem 160 bits de sorteio: não precisa de conta lenta, só de separar a finalidade.
const kitKey = (code: Uint8Array, vaultId: string) => hkdf(sha256, code, utf8(vaultId), utf8(context('kit')), VAULT_KEY_BYTES);

export function wrapWithKit(key: VaultKey, code: Uint8Array, vaultId: string, random: RandomBytes): string {
  return seal(kitKey(code, vaultId), context('kit', vaultId), key, random);
}

export function unwrapWithKit(wrapped: string, code: Uint8Array, vaultId: string): VaultKey {
  return vaultKey(unseal(kitKey(code, vaultId), context('kit', vaultId), wrapped));
}

function vaultKey(bytes: Uint8Array): VaultKey {
  if (bytes.length !== VAULT_KEY_BYTES) throw new VaultOpenError();
  return bytes;
}
