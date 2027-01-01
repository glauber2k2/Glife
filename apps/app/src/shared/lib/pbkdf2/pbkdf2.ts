// PBKDF2-SHA256 no site, pelo navegador. Abre arquivos exportados por outros gerenciadores.
import type { Pbkdf2 } from './types';

export const pbkdf2: Pbkdf2 = async (password, salt, iterations, size) => {
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: Uint8Array.from(salt), iterations }, key, size * 8));
};
