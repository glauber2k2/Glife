// UUID v5 (RFC 9562): o mesmo valor dá sempre o mesmo id, então dois aparelhos sem internet gravam a mesma linha.
// Fora do index: só quem usa carrega a biblioteca de hash.
import { sha1 } from '@noble/hashes/legacy.js';
import { hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';

export function uuidV5(namespace: string, value: string): string {
  const ns = hexToBytes(namespace.replaceAll('-', ''));
  const name = utf8ToBytes(value);
  const input = new Uint8Array(ns.length + name.length);
  input.set(ns);
  input.set(name, ns.length);
  const bytes = sha1(input).slice(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
