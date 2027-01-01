import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  GENERATOR_DEFAULTS,
  blankContent,
  cleanSite,
  currentVersion,
  generatePassword,
  generatePhrase,
  nextContent,
  nextVersionTime,
  orderVersions,
  searchItems,
  strength,
  type ItemContent,
} from '../index.ts';

const random = (n: number) => new Uint8Array(randomBytes(n));
const login = (over: Partial<ItemContent> = {}): ItemContent => ({ ...blankContent('login', '2026-01-01T00:00:00.000Z'), name: 'Banco', password: 'velha', ...over });

describe('versões', () => {
  it('vale a mais nova; no mesmo instante, a de maior id, em qualquer ordem e formato de data', () => {
    const a = { id: 'aaaa', createdAt: '2026-12-31T12:00:00.000Z' };
    const b = { id: 'bbbb', createdAt: '2026-12-31 12:00:00Z' };
    const c = { id: 'cccc', createdAt: '2026-12-31T11:59:59.999Z' };
    for (const list of [[a, b, c], [c, b, a], [b, a, c]]) {
      expect(currentVersion(list)).toBe(b);
      expect(orderVersions(list)).toEqual([b, a, c]);
    }
    expect(currentVersion([])).toBeNull();
  });

  it('relógio atrasado não esconde a edição nova', () => {
    const now = new Date('2026-12-31T11:00:00.000Z');
    expect(nextVersionTime({ id: 'a', createdAt: '2026-12-31T12:00:00.000Z' }, now)).toBe('2026-12-31T12:00:00.001Z');
    expect(nextVersionTime({ id: 'a', createdAt: '2026-12-31T10:00:00.000Z' }, now)).toBe('2026-12-31T11:00:00.000Z');
    expect(nextVersionTime(null, now)).toBe('2026-12-31T11:00:00.000Z');
  });

  it('a data da troca só muda quando a senha muda', () => {
    const now = new Date('2026-12-31T12:00:00.000Z');
    expect(nextContent(login(), { name: 'Banco novo' }, now)).toEqual(login({ name: 'Banco novo' }));
    expect(nextContent(login(), { password: 'nova' }, now)).toEqual(login({ password: 'nova', passwordChangedAt: now.toISOString() }));
    expect(nextContent(login(), { password: 'velha' }, now).passwordChangedAt).toBe('2026-01-01T00:00:00.000Z');
  });
});

describe('gerador', () => {
  it('padrão de 20, com todos os grupos pedidos', () => {
    for (let i = 0; i < 300; i++) {
      const p = generatePassword(GENERATOR_DEFAULTS, random);
      expect(p).toHaveLength(20);
      for (const group of [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/]) expect(p).toMatch(group);
    }
  });

  it('respeita 8 e 64 e só usa o que foi pedido', () => {
    const only = { ...GENERATOR_DEFAULTS, upper: false, symbols: false };
    expect(generatePassword({ ...only, length: 2 }, random)).toMatch(/^[a-z0-9]{8}$/);
    expect(generatePassword({ ...only, length: 500 }, random)).toMatch(/^[a-z0-9]{64}$/);
    expect(generatePassword({ length: 12, lower: false, upper: false, digits: false, symbols: false, avoidSimilar: false }, random)).toMatch(/^[a-z]{12}$/);
  });

  it('sem parecidos nunca traz O, 0, I, l ou 1', () => {
    for (let i = 0; i < 500; i++) expect(generatePassword({ ...GENERATOR_DEFAULTS, avoidSimilar: true }, random)).not.toMatch(/[O0Il1]/);
  });

  it('10 mil sorteios sem viés visível', () => {
    const count = new Map<string, number>();
    const options = { length: 10, lower: true, upper: false, digits: false, symbols: false, avoidSimilar: false };
    for (let i = 0; i < 10_000; i++) for (const l of generatePassword(options, random)) count.set(l, (count.get(l) ?? 0) + 1);
    const expected = 100_000 / 26;
    const chi = [...'abcdefghijklmnopqrstuvwxyz'].reduce((sum, l) => sum + ((count.get(l) ?? 0) - expected) ** 2 / expected, 0);
    // 25 graus de liberdade: passar de 70 por acaso é menos de 1 em 100 mil.
    expect(chi).toBeLessThan(70);
  });

  it('descarta o sorteio que criaria viés', () => {
    const draws = [[255, 255, 255, 255], [0, 0, 0, 0]];
    const only = { length: 8, lower: true, upper: false, digits: false, symbols: false, avoidSimilar: false };
    let asked = 0;
    const fake = () => { asked++; return Uint8Array.from(draws[Math.min(asked - 1, 1)]!); };
    expect(generatePassword(only, fake)).toBe('aaaaaaaa');
    expect(asked).toBe(9);
  });

  it('frase com palavras em português, sem acento', () => {
    expect(generatePhrase(5, random)).toMatch(/^[a-z]+(-[a-z]+){4}$/);
    expect(generatePhrase(5, random, ' ').split(' ')).toHaveLength(5);
    const seen = new Set<string>();
    for (let i = 0; i < 4000; i++) for (const w of generatePhrase(5, random).split('-')) seen.add(w);
    expect(seen.size).toBeGreaterThan(2030);
    expect(seen.size).toBeLessThanOrEqual(2048);
  });

  it('força', () => {
    for (const weak of ['', 'abc', '123456789012', 'senha123', 'aaaaaaaaaaaaaaaa', 'Prova123', 'glauber1990', 'João2024!']) expect(strength(weak), weak).toBe('weak');
    expect(strength('k9$Lm2xQ')).toBe('fair');
    expect(strength(generatePassword(GENERATOR_DEFAULTS, random))).toBe('strong');
  });
});

describe('lista', () => {
  const items = [
    { id: '1', content: login({ name: 'Zelo', username: 'joao@exemplo.com' }) },
    { id: '2', content: login({ name: 'Café São João', sites: ['cafe.com.br'] }) },
    { id: '3', content: null },
    { id: '4', content: login({ name: 'água', favorite: true, password: 'segredo', notes: 'anotação' }) },
  ];
  const ids = (text: string) => searchItems(items, text).map((i) => i.id);

  it('sem busca: favoritos, depois ordem alfabética, ilegíveis no fim', () => {
    expect(ids('  ')).toEqual(['4', '2', '1', '3']);
  });

  it('acha por nome, usuário e site, sem acento nem maiúscula; nunca pela senha ou nota', () => {
    expect(ids('SAO joao')).toEqual(['2']);
    expect(ids('joao')).toEqual(['2', '1']);
    expect(ids('cafe.com')).toEqual(['2']);
    expect(ids('segredo')).toEqual([]);
    expect(ids('anotacao')).toEqual([]);
  });
});

describe('site', () => {
  it('guarda só o endereço', () => {
    expect(cleanSite(' https://WWW.Exemplo.com.br:443/entrar?x=1 ')).toBe('exemplo.com.br');
    expect(cleanSite('exemplo.com/login')).toBe('exemplo.com');
    expect(cleanSite('https://pessoa:x@exemplo.com/')).toBe('exemplo.com');
    expect(cleanSite('192.168.0.1')).toBe('192.168.0.1');
    expect(cleanSite('café.com.br')).toBe('café.com.br');
    for (const bad of ['', '   ', 'https://', 'duas palavras']) expect(cleanSite(bad)).toBeNull();
  });
});
