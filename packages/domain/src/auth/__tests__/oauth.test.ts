import { describe, expect, it } from 'vitest';

import { parseAuthorizationId } from '../index.ts';

describe('parseAuthorizationId', () => {
  it('curto demais: inválido', () => {
    expect(parseAuthorizationId('abc')).toBeNull();
  });

  it('longo demais: inválido', () => {
    expect(parseAuthorizationId('a'.repeat(129))).toBeNull();
  });

  it('caracteres fora de [A-Za-z0-9_-]: inválido', () => {
    expect(parseAuthorizationId('x/y../..')).toBeNull();
  });

  it('não-texto (ex.: lista do Expo Router): inválido', () => {
    expect(parseAuthorizationId(['abcdefgh12345678'])).toBeNull();
    expect(parseAuthorizationId(undefined)).toBeNull();
  });

  it('id válido: devolve o próprio id', () => {
    const id = 'Ab3_-9xYz0Ab3_-9xYz0Ab3_-9xYz012';
    expect(parseAuthorizationId(id)).toBe(id);
  });
});
