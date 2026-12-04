// Versículo do dia: uma lista curta de passagens conhecidas, escolhida pela data (sempre a mesma no mesmo dia e sem
// rede). O texto vem da tradução do aparelho; aqui só ficam as referências.
import type { BibleRef } from './refs.ts';

const VERSES: readonly (readonly [book: string, chapter: number, verse: number])[] = [
  ['PHP', 1, 21],
  ['PSA', 23, 1],
  ['JHN', 3, 16],
  ['ROM', 8, 28],
  ['PRO', 3, 5],
  ['ISA', 41, 10],
  ['MAT', 11, 28],
  ['PHP', 4, 13],
  ['JOS', 1, 9],
  ['PSA', 46, 1],
  ['JHN', 14, 6],
  ['ROM', 12, 2],
  ['LAM', 3, 22],
  ['2CO', 5, 17],
  ['GAL', 2, 20],
  ['EPH', 2, 8],
  ['HEB', 11, 1],
  ['JAS', 1, 5],
  ['1PE', 5, 7],
  ['1JN', 4, 19],
  ['PSA', 119, 105],
  ['MAT', 6, 33],
  ['JHN', 15, 5],
  ['ROM', 5, 8],
  ['ISA', 40, 31],
  ['PSA', 37, 5],
  ['COL', 3, 23],
  ['1TH', 5, 17],
  ['MIC', 6, 8],
  ['PSA', 91, 1],
  ['JER', 29, 11],
];

/** Passagem do dia para uma data `AAAA-MM-DD` (o mesmo dia dá sempre a mesma). */
export function verseOfDay(date: string): BibleRef & { verse: number } {
  const days = Math.floor(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000);
  const [book, chapter, verse] = VERSES[days % VERSES.length]!;
  return { book, chapter, verse };
}
