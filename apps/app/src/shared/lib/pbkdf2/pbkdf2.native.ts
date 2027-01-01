// PBKDF2-SHA256 nativo (OpenSSL), fora da thread de JS: no Hermes, 70 mil voltas em JS levariam muitos segundos.
import { pbkdf2 as derive } from 'react-native-quick-crypto';

import type { Pbkdf2 } from './types';

export const pbkdf2: Pbkdf2 = (password, salt, iterations, size) =>
  new Promise((resolve, reject) => {
    derive(password, salt, iterations, size, 'sha256', (error, key) => {
      if (error || !key) reject(error ?? new Error('pbkdf2 não devolveu a chave'));
      else resolve(new Uint8Array(key.buffer, key.byteOffset, key.byteLength));
    });
  });
