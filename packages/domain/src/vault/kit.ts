// Kit de recuperação: 160 bits sorteados em Base32 de Crockford (sem I, L, O, U) mais 4 letras de conferência.
import { sha256 } from '@noble/hashes/sha2.js';

import { concat, utf8, type RandomBytes } from './bytes.ts';
import { context } from './seal.ts';

const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_BYTES = 20;
const CODE_LETTERS = 32;
const CHECK_LETTERS = 4;
export const KIT_GROUP = 4;
export const KIT_GROUPS = (CODE_LETTERS + CHECK_LETTERS) / KIT_GROUP;

export type KitParse = { ok: true; code: Uint8Array } | { ok: false; reason: 'length' | 'char' | 'check' };

function toLetters(bytes: Uint8Array, count: number): string {
  let out = '';
  let buffer = 0;
  let bits = 0;
  for (const b of bytes) {
    buffer = ((buffer & 31) << 8) | b;
    bits += 8;
    while (bits >= 5 && out.length < count) {
      bits -= 5;
      out += LETTERS[(buffer >> bits) & 31];
    }
  }
  return out;
}

function toBytes(letters: string): Uint8Array {
  const out = new Uint8Array((letters.length * 5) / 8);
  let buffer = 0;
  let bits = 0;
  let at = 0;
  for (const l of letters) {
    buffer = ((buffer & 255) << 5) | LETTERS.indexOf(l);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (buffer >> bits) & 255;
    }
  }
  return out;
}

const checkOf = (code: Uint8Array) => toLetters(sha256(concat(utf8(`${context('kit')}|`), code)), CHECK_LETTERS);

/** Maiúsculas, sem separador e com as trocas comuns desfeitas (O vira 0; I e L viram 1). */
export function normalizeKit(text: string): string {
  return text.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
}

export function createKit(random: RandomBytes): string {
  const code = random(CODE_BYTES);
  return (toLetters(code, CODE_LETTERS) + checkOf(code)).match(/.{4}/g)!.join('-');
}

export function parseKit(text: string): KitParse {
  const letters = normalizeKit(text);
  if ([...letters].some((l) => !LETTERS.includes(l))) return { ok: false, reason: 'char' };
  if (letters.length !== CODE_LETTERS + CHECK_LETTERS) return { ok: false, reason: 'length' };
  const code = toBytes(letters.slice(0, CODE_LETTERS));
  return checkOf(code) === letters.slice(CODE_LETTERS) ? { ok: true, code } : { ok: false, reason: 'check' };
}
