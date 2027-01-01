// Arquivo exportado pelo Samsung Pass (formato não oficial, conferido com um arquivo real na versão 34):
// base64( sal 20 + iv 16 + AES-256-CBC ), chave por PBKDF2-SHA256. Dentro, tabelas separadas por `next_table`, com cada
// célula em base64. Tudo acontece no aparelho.
import { cbc } from '@noble/ciphers/aes.js';

import { fromBase64, fromUtf8, utf8 } from './bytes.ts';
import { ImportError, collect, type Found } from './transfer.ts';

/** PBKDF2 com SHA-256 (nativo no Android). */
export type Pbkdf2 = (password: Uint8Array, salt: Uint8Array, iterations: number, size: number) => Promise<Uint8Array>;

const ROUNDS = 70_000;
const NULL = '&&&NULL&&&';
const NOTES = { title: ['note_title'], text: ['note_detail', 'note_details'] };

const cellOf = (text: string) => {
  const value = fromUtf8(fromBase64(text.trim()));
  return value === NULL ? '' : value;
};
const rowOf = (line: string): string[] | null => {
  try {
    return line.split(';').map(cellOf);
  } catch {
    return null;
  }
};

async function decrypt(file: string, password: string, pbkdf2: Pbkdf2): Promise<string> {
  let raw: Uint8Array;
  try {
    raw = fromBase64(file.replace(/\s+/g, ''));
  } catch {
    throw new ImportError('damaged');
  }
  if (raw.length < 52 || (raw.length - 36) % 16) throw new ImportError('damaged');
  const key = await pbkdf2(utf8(password), raw.subarray(0, 20), ROUNDS, 32);
  try {
    const text = fromUtf8(cbc(key, raw.subarray(20, 36)).decrypt(raw.subarray(36)));
    if (/^\s*\d{1,4}\s*\n/.test(text)) return text;
  } catch {
    // Senha errada quase sempre quebra o fim do bloco.
  } finally {
    key.fill(0);
  }
  throw new ImportError('password');
}

export async function openSpass(file: string, password: string, pbkdf2: Pbkdf2, now: Date): Promise<Found> {
  const text = await decrypt(file, password, pbkdf2);
  const tables = text
    .split('next_table')
    .slice(1)
    .map((t) => t.split(/\r?\n/).filter((l) => l.trim()))
    .filter((t) => t.length)
    .map(([head, ...lines]) => ({ header: head!.split(';').map((h) => h.trim().toLowerCase()), lines }));
  const logins = tables.find((t) => t.header.includes('password_value'));
  if (!logins) throw new ImportError('unknown');
  const found = collect(logins.header, logins.lines.map(rowOf), now);
  for (const { header, lines } of tables) {
    if (header === logins.header) continue;
    const title = header.findIndex((h) => NOTES.title.includes(h));
    const body = header.findIndex((h) => NOTES.text.includes(h));
    if (title < 0 || body < 0) {
      found.left += lines.length;
      continue;
    }
    const rows = lines.map(rowOf).map((r) => (r?.length === header.length ? ['note', r[title]!, '', r[body]!] : null));
    const notes = collect(['type', 'name', 'password', 'note'], rows, now);
    found.items.push(...notes.items);
    // Nota só com título: não há o que guardar.
    found.broken += notes.broken + notes.noPassword;
  }
  if (!found.items.length && !found.broken) throw new ImportError('empty');
  return found;
}
