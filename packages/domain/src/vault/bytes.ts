// Bytes e textos do cofre: base64 canônico, UTF-8 e junção. Nada aqui registra conteúdo.
export type VaultKey = Uint8Array;
/** Sorteio criptográfico (expo-crypto no app). */
export type RandomBytes = (n: number) => Uint8Array;

/** Único erro ao abrir algo do cofre. Não diz o motivo nem leva conteúdo: senha errada e dado alterado são iguais. */
export class VaultOpenError extends Error {
  constructor() {
    super('Não deu para abrir.');
    this.name = 'VaultOpenError';
  }
}

export const utf8 = (text: string) => new TextEncoder().encode(text);
export const fromUtf8 = (bytes: Uint8Array) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const CHUNK = 8192;

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += CHUNK) text += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(text);
}

export function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}
