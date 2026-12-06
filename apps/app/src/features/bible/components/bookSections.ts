// Grupos de livros da tela Livros (protótipo Bíblia, 06/12/2026), na ordem do cânon.
export interface BookSection {
  name: string;
  testament: 'AT' | 'NT';
  books: readonly string[];
}

const books = (s: string) => s.split(' ');

export const BOOK_SECTIONS: readonly BookSection[] = [
  { name: 'Pentateuco', testament: 'AT', books: books('GEN EXO LEV NUM DEU') },
  { name: 'Históricos', testament: 'AT', books: books('JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST') },
  { name: 'Poéticos', testament: 'AT', books: books('JOB PSA PRO ECC SNG') },
  { name: 'Profetas maiores', testament: 'AT', books: books('ISA JER LAM EZK DAN') },
  { name: 'Profetas menores', testament: 'AT', books: books('HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL') },
  { name: 'Evangelhos', testament: 'NT', books: books('MAT MRK LUK JHN') },
  { name: 'História', testament: 'NT', books: books('ACT') },
  { name: 'Cartas de Paulo', testament: 'NT', books: books('ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM') },
  { name: 'Cartas gerais', testament: 'NT', books: books('HEB JAS 1PE 2PE 1JN 2JN 3JN JUD') },
  { name: 'Profecia', testament: 'NT', books: books('REV') },
];
