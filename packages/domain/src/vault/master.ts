// Regras da senha-mestra. Espaço nas pontas ou repetido não conta: o teclado do celular acrescenta espaço sozinho.
import { utf8 } from './bytes.ts';

export const MASTER_MIN = 12;

/** NFC: "é" digitado como um caractere ou como "e" + acento é a mesma senha. */
const normalize = (password: string) => password.normalize('NFC').trim().replace(/\s+/g, ' ');

export const masterBytes = (password: string) => utf8(normalize(password));

/** As duas digitações da senha-mestra são a mesma? */
export const sameMaster = (a: string, b: string) => normalize(a) === normalize(b);

const COMMON = /senha|password|glife|qwerty|admin|teste|acesso|brasil|mudar|segredo/g;
const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];

const neighbours = (a: string, b: string) =>
  Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) === 1 || ROWS.some((row) => row.includes(a + b) || row.includes(b + a));

/** Poucas letras diferentes, ou quase tudo em sequência (1234, abcd, qwerty). */
function sequential(text: string): boolean {
  const letters = [...text];
  if (new Set(letters).size < 5) return true;
  const pairs = letters.slice(1).filter((l, i) => neighbours(letters[i]!, l)).length;
  return pairs / (letters.length - 1) >= 0.6;
}

/** Fácil de adivinhar, também depois de tirar as palavras que todo mundo usa. */
export function predictable(password: string): boolean {
  const plain = password.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const rest = plain.replace(COMMON, '');
  return sequential(plain) || (rest !== plain && sequential(rest));
}

export function checkMaster(password: string): 'ok' | 'short' | 'obvious' {
  const text = normalize(password);
  if ([...text].length < MASTER_MIN) return 'short';
  return predictable(text) ? 'obvious' : 'ok';
}
