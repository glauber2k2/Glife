// Selo do cofre: AES-256-GCM com nonce sorteado. Formato binário (em base64): versão (1) | nonce (12) | cifra + marca (16).
// O contexto (para que serve e de quem é) entra como dado autenticado: trocar um registro por outro é notado.
import { gcm } from '@noble/ciphers/aes.js';

import { VaultOpenError, concat, fromBase64, fromUtf8, toBase64, utf8, type RandomBytes, type VaultKey } from './bytes.ts';
import { itemContentSchema, type ItemContent } from './model.ts';

const VERSION = 1;
const NONCE = 12;
const TAG = 16;
const BLOCK = 256;
const LENGTH = 4;
/** Limite da coluna `sealed` no banco (em letras de base64). Passar dele seria recusado no envio. */
export const SEALED_MAX = 131_072;

/** Contexto autenticado. Os campos nunca têm `|` (UUID, número ou base64). */
export const context = (...parts: (string | number)[]) => ['glife-cofre/1', ...parts].join('|');

export function seal(key: Uint8Array, aad: string, plain: Uint8Array, random: RandomBytes): string {
  const nonce = random(NONCE);
  return toBase64(concat(Uint8Array.of(VERSION), nonce, gcm(key, nonce, utf8(aad)).encrypt(plain)));
}

export function unseal(key: Uint8Array, aad: string, sealed: string): Uint8Array {
  try {
    const raw = fromBase64(sealed);
    if (raw[0] !== VERSION || raw.length < 1 + NONCE + TAG) throw new VaultOpenError();
    return gcm(key, raw.slice(1, 1 + NONCE), utf8(aad)).decrypt(raw.slice(1 + NONCE));
  } catch {
    throw new VaultOpenError();
  }
}

/** Tamanho do texto completado: esconde quantas letras a senha tem. */
export const sealedSize = (length: number) => Math.ceil((length + LENGTH) / BLOCK) * BLOCK;

function pad(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(sealedSize(bytes.length));
  new DataView(out.buffer).setUint32(0, bytes.length);
  out.set(bytes, LENGTH);
  return out;
}

function unpad(bytes: Uint8Array): Uint8Array {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  if (length > bytes.length - LENGTH) throw new VaultOpenError();
  return bytes.slice(LENGTH, LENGTH + length);
}

export interface ItemIds {
  vaultId: string;
  itemId: string;
  versionId: string;
}

const itemContext = ({ vaultId, itemId, versionId }: ItemIds) => context('item', vaultId, itemId, versionId);

export function sealItem(key: VaultKey, ids: ItemIds, content: ItemContent, random: RandomBytes): string {
  const sealed = seal(key, itemContext(ids), pad(utf8(JSON.stringify(itemContentSchema.parse(content)))), random);
  if (sealed.length > SEALED_MAX) throw new RangeError('item grande demais');
  return sealed;
}

export function openItem(key: VaultKey, ids: ItemIds, sealed: string): ItemContent {
  const plain = unseal(key, itemContext(ids), sealed);
  try {
    return itemContentSchema.parse(JSON.parse(fromUtf8(unpad(plain))));
  } catch {
    throw new VaultOpenError();
  }
}
