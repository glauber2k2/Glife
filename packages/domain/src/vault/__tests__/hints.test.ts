import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { blankContent, generatePhrase, samePassword, sameSite, siteName, usedAccounts, type ItemContent } from '../index.ts';

const login = (over: Partial<ItemContent>): ItemContent => ({ ...blankContent('login', '2026-01-01T00:00:00.000Z'), ...over });

describe('nome a partir do site', () => {
  it('tira o endereço e deixa o nome', () => {
    expect(siteName('https://www.minhaloja.com.br/entrar?x=1')).toBe('Minhaloja');
    expect(siteName('conta.bancoaurora.example')).toBe('Bancoaurora');
    expect(siteName('exemplo.co.uk')).toBe('Exemplo');
    expect(siteName('água.gov.br')).toBe('Água');
  });

  it('nome de app fica como foi escrito', () => {
    expect(siteName(' Banco Aurora ')).toBe('Banco Aurora');
    expect(siteName('Netflix')).toBe('Netflix');
  });

  it('sem nome para tirar, não inventa', () => {
    for (const none of ['', '  ', 'https://', '192.168.0.1', '.com']) expect(siteName(none), none).toBe('');
  });
});

describe('avisos do formulário', () => {
  const items = [
    { id: '1', content: login({ name: 'Loja', username: 'ana@exemplo.com', password: 'igual', sites: ['loja.example'] }) },
    { id: '2', content: login({ name: 'Cine', username: 'ana@exemplo.com', password: 'outra', sites: ['cine.example', 'tv.example'] }) },
    { id: '3', content: login({ name: 'Luz', username: '000', password: '' }) },
    { id: '4', content: null },
    { id: '5', content: { ...login({ name: 'Wi-Fi', username: '', password: 'igual' }), kind: 'note' as const } },
  ];

  it('acha a conta do mesmo site, em qualquer forma de escrever', () => {
    expect(sameSite(items, 'https://www.TV.example/a', null)?.id).toBe('2');
    expect(sameSite(items, 'tv.example', '2')).toBeNull();
    expect(sameSite(items, 'example', null)).toBeNull();
    expect(sameSite(items, '', null)).toBeNull();
  });

  it('acha a senha repetida, menos no próprio item; vazia nunca repete', () => {
    expect(samePassword(items, 'igual', null)?.id).toBe('1');
    expect(samePassword(items, 'igual', '1')?.id).toBe('5');
    expect(samePassword(items, 'outra', '2')).toBeNull();
    expect(samePassword(items, '', null)).toBeNull();
  });

  it('sugere as contas mais usadas, sem repetir', () => {
    expect(usedAccounts(items, 3)).toEqual(['ana@exemplo.com', '000']);
    expect(usedAccounts(items, 1)).toEqual(['ana@exemplo.com']);
    expect(usedAccounts([], 3)).toEqual([]);
  });
});

it('frase com número no fim', () => {
  const random = (n: number) => new Uint8Array(randomBytes(n));
  for (let i = 0; i < 200; i++) expect(generatePhrase(6, random, '-', true)).toMatch(/^[a-z]+(-[a-z]+){5}-[1-9][0-9]$/);
});
