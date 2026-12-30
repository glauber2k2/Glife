import { localNow } from '@glife/domain/time';
import { useEffect, useMemo, useState } from 'react';

import type { BibleSlice } from '@/shared/widgets';

import { lastSlice, planSlice, verseSlice } from '../components/bibleWidgets';
import { useBibleText, usePlansMaybe } from './BibleData';

/** null antes da primeira leitura. */
export function useBibleWidgets(): BibleSlice | null {
  const { text, chapterCache, translation, last } = useBibleText();
  const plans = usePlansMaybe()?.data ?? null;
  const today = localNow().date;
  const { id, abbr } = translation;

  const key = `${id}/${today}`;
  const [verses, setVerses] = useState<{ key: string; list: BibleSlice['verses'] } | null>(null);
  useEffect(() => {
    let active = true;
    // Direto do texto: 31 capítulos não podem expulsar do cache os que a leitura usa.
    void verseSlice(today, abbr, (book, chapter) => text.chapter(id, book, chapter)).then((list) => active && setVerses({ key, list }));
    return () => {
      active = false;
    };
  }, [text, id, abbr, today, key]);

  const at = last ? `${id}/${last.book}/${last.chapter}` : null;
  const [length, setLength] = useState<{ at: string; verses: number } | null>(null);
  const { book, chapter } = last ?? {};
  useEffect(() => {
    if (!at || !book || !chapter) return;
    let active = true;
    chapterCache.get(id, book, chapter).then(
      (v) => active && setLength(v ? { at, verses: v.length } : null),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [chapterCache, id, book, chapter, at]);

  return useMemo(
    () => (plans && verses?.key === key ? { verses: verses.list, last: lastSlice(last, length && length.at === at ? length.verses : null), plan: planSlice(plans, today) } : null),
    [plans, verses, key, last, length, at, today],
  );
}

/** Marca como lidos os capítulos de um dia do plano. null sem sessão. */
export function useMarkPlanRead(): ((planId: string, refs: readonly string[], on: string) => Promise<void>) | null {
  const repo = usePlansMaybe()?.repo ?? null;
  return useMemo(() => (repo ? (planId, refs, on) => repo.markRead(planId, refs, on) : null), [repo]);
}
