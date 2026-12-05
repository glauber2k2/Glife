import { BIBLE_BOOKS } from '@glife/domain/bible';
import { describe, expect, it } from 'vitest';

import { bibleBookSections } from '../src/features/bible/components/bookGroups';
import { buildHomeTips, buildPlanGridCells } from '../src/features/bible/components/homeTips';

describe('grupos de livros do protótipo', () => {
  it('cobre todos os 66 livros (39 AT + 27 NT) sem repetir e na ordem do cânon', () => {
    const at = bibleBookSections('AT');
    const nt = bibleBookSections('NT');
    const atBooks = at.flatMap((s) => s.books);
    const ntBooks = nt.flatMap((s) => s.books);
    expect(at).toHaveLength(5);
    expect(nt).toHaveLength(5);
    expect(atBooks).toHaveLength(39);
    expect(ntBooks).toHaveLength(27);
    expect([...atBooks, ...ntBooks].map((b) => b.code)).toEqual(BIBLE_BOOKS.map((b) => b.code));
    expect(nt[1]?.countLabel).toBe('1 livro');
    expect(nt[0]?.countLabel).toBe('4 livros');
  });
});

describe('dicas vivas do Glife na raiz', () => {
  it('usa a última leitura e o plano ativo quando existem', () => {
    const tips = buildHomeTips({
      last: { book: 'ROM', chapter: 8, verse: 18 },
      activePlan: { name: 'Romanos em 16 dias', remainingDays: 9, streak: 7 },
    });
    expect(tips[0]).toContain('Romanos 8:18');
    expect(tips[1]).toContain('9 dias');
    expect(tips[1]).toContain('7 dias seguidos');
    expect(tips[2]).toContain('Grife um versículo');
  });

  it('traz convites limpos quando ainda não há leitura nem plano', () => {
    const tips = buildHomeTips({ last: null, activePlan: null });
    expect(tips[0]).toContain('Gênesis 1');
    expect(tips[1]).toContain('plano de leitura');
  });
});

describe('grade de dias dos planos', () => {
  it('marca lidos, dia atual, perdidos e a ler; em planos longos centraliza no dia atual', () => {
    const cells = buildPlanGridCells(16, [1, 2, 3], [4], 5, 16);
    expect(cells).toHaveLength(16);
    expect(cells[0]).toEqual({ day: 1, state: 'done' });
    expect(cells[3]).toEqual({ day: 4, state: 'missed' });
    expect(cells[4]).toEqual({ day: 5, state: 'current' });
    expect(cells[5]).toEqual({ day: 6, state: 'todo' });

    const long = buildPlanGridCells(90, [1, 2], [], 50, 16);
    expect(long).toHaveLength(16);
    expect(long.some((c) => c.day === 50 && c.state === 'current')).toBe(true);
  });
});
