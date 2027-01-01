// Gerador de senhas. Todo sorteio vem do gerador criptográfico e descarta os valores que criariam viés.
import type { RandomBytes } from './bytes.ts';
import { predictable } from './master.ts';
import { WORDS } from './words.ts';

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

export interface GeneratorOptions {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  avoidSimilar: boolean;
}

export const GENERATOR_DEFAULTS: GeneratorOptions = { length: 20, lower: true, upper: true, digits: true, symbols: true, avoidSimilar: false };

const GROUPS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%&*-_=+?.' } as const;
const SIMILAR = /[O0Il1]/g;
const RANGE = 2 ** 32;

/** Inteiro de 0 a `max - 1`, todos com a mesma chance. */
export function randomInt(max: number, random: RandomBytes): number {
  const limit = RANGE - (RANGE % max);
  for (;;) {
    const b = random(4);
    const n = ((b[0]! << 24) | (b[1]! << 16) | (b[2]! << 8) | b[3]!) >>> 0;
    if (n < limit) return n % max;
  }
}

export function generatePassword(options: GeneratorOptions, random: RandomBytes): string {
  const length = Math.min(PASSWORD_MAX, Math.max(PASSWORD_MIN, Math.trunc(options.length)));
  const asked = (Object.keys(GROUPS) as (keyof typeof GROUPS)[]).filter((g) => options[g]);
  const groups = (asked.length > 0 ? asked : (['lower'] as const)).map((g) => (options.avoidSimilar ? GROUPS[g].replace(SIMILAR, '') : GROUPS[g]));
  const letters = groups.join('');
  // Sorteia a senha inteira de novo se faltar um grupo: trocar uma letra à força deixaria o resultado previsível.
  for (;;) {
    let out = '';
    while (out.length < length) out += letters[randomInt(letters.length, random)];
    if (groups.every((g) => [...out].some((l) => g.includes(l)))) return out;
  }
}

/** `number`: termina com um número de dois algarismos, para sites que exigem um. */
export const generatePhrase = (count: number, random: RandomBytes, separator = '-', number = false): string =>
  [...Array.from({ length: count }, () => WORDS[randomInt(WORDS.length, random)]), ...(number ? [10 + randomInt(90, random)] : [])].join(separator);

export type Strength = 'weak' | 'fair' | 'strong';

/** Uma palavra e um número no fim ("glauber1990"): quem tenta adivinhar começa por aí. */
const WORD_AND_NUMBER = /^\p{L}{1,10}\d{1,4}[^\p{L}\d]?$/u;

/** Estimativa pelo tamanho e pela variedade; sequências e palavras comuns são sempre fracas. */
export function strength(password: string): Strength {
  if (predictable(password) || WORD_AND_NUMBER.test(password.normalize('NFC'))) return 'weak';
  const pool = (/[a-z]/.test(password) ? 26 : 0) + (/[A-Z]/.test(password) ? 26 : 0) + (/[0-9]/.test(password) ? 10 : 0) + (/[^a-zA-Z0-9]/.test(password) ? 20 : 0);
  const bits = [...password].length * Math.log2(pool);
  return bits < 45 ? 'weak' : bits < 75 ? 'fair' : 'strong';
}
