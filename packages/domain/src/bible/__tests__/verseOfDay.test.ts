import { describe, expect, it } from 'vitest';

import { getBook } from '../books.ts';
import { verseOfDay } from '../verseOfDay.ts';

describe('versículo do dia', () => {
  it('é o mesmo no mesmo dia e muda no dia seguinte', () => {
    expect(verseOfDay('2026-12-04')).toEqual(verseOfDay('2026-12-04'));
    expect(verseOfDay('2026-12-04')).not.toEqual(verseOfDay('2026-12-05'));
  });

  it('só aponta para livros que existem', () => {
    for (let d = 1; d <= 31; d++) {
      const ref = verseOfDay(`2027-01-${String(d).padStart(2, '0')}`);
      expect(getBook(ref.book), ref.book).toBeTruthy();
    }
  });
});
