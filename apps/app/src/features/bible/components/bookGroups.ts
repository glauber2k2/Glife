// Agrupamento canônico dos 66 livros da Bíblia (protótipo Main.dc.html): 5 seções no Antigo Testamento (39 livros)
// e 5 no Novo Testamento (27 livros), mantendo a ordem exata do cânon.
import { getBook, type BibleBook } from '@glife/domain/bible';

export interface BookSection {
  title: string;
  countLabel: string;
  books: BibleBook[];
}

const AT_GROUPS: readonly [string, readonly string[]][] = [
  ['Pentateuco', ['GEN', 'EXO', 'LEV', 'NUM', 'DEU']],
  ['Históricos', ['JOS', 'JDG', 'RUT', '1SA', '2SA', '1KI', '2KI', '1CH', '2CH', 'EZR', 'NEH', 'EST']],
  ['Poéticos', ['JOB', 'PSA', 'PRO', 'ECC', 'SNG']],
  ['Profetas maiores', ['ISA', 'JER', 'LAM', 'EZK', 'DAN']],
  ['Profetas menores', ['HOS', 'JOL', 'AMO', 'OBA', 'JON', 'MIC', 'NAM', 'HAB', 'ZEP', 'HAG', 'ZEC', 'MAL']],
];

const NT_GROUPS: readonly [string, readonly string[]][] = [
  ['Evangelhos', ['MAT', 'MRK', 'LUK', 'JHN']],
  ['História', ['ACT']],
  ['Cartas de Paulo', ['ROM', '1CO', '2CO', 'GAL', 'EPH', 'PHP', 'COL', '1TH', '2TH', '1TI', '2TI', 'TIT', 'PHM']],
  ['Cartas gerais', ['HEB', 'JAS', '1PE', '2PE', '1JN', '2JN', '3JN', 'JUD']],
  ['Profecia', ['REV']],
];

export function bibleBookSections(testament: 'AT' | 'NT'): BookSection[] {
  const defs = testament === 'AT' ? AT_GROUPS : NT_GROUPS;
  return defs.map(([title, codes]) => {
    const books = codes.map((c) => getBook(c)).filter((b): b is BibleBook => b !== undefined);
    return {
      title,
      countLabel: `${books.length} ${books.length === 1 ? 'livro' : 'livros'}`,
      books,
    };
  });
}
