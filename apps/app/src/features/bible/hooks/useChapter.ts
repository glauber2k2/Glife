// Versículos de um capítulo na tradução escolhida: lê na hora do cache em memória (`peek`) sem piscar "carregando"
// e já prepara o capítulo anterior e o próximo por trás.
import { useEffect, useState } from 'react';

import { neighborChapter } from '../components/navigation';
import { useBibleText } from './BibleData';

export type ChapterState = { status: 'loading' } | { status: 'ready'; verses: string[] } | { status: 'missing' } | { status: 'error' };

export function useChapter(translationId: string, book: string, chapter: number, retry = 0): ChapterState {
  const { chapterCache } = useBibleText();
  const key = `${translationId}/${book}/${chapter}/${retry}`;
  const cached = retry === 0 ? chapterCache.peek(translationId, book, chapter) : undefined;
  const [state, setState] = useState<{ key: string; value: ChapterState }>(() => ({
    key,
    value: cached === undefined ? { status: 'loading' } : cached ? { status: 'ready', verses: cached } : { status: 'missing' },
  }));

  useEffect(() => {
    if (cached !== undefined) return;
    let active = true;
    chapterCache.get(translationId, book, chapter, { fresh: retry > 0 }).then(
      (verses) => active && setState({ key, value: verses ? { status: 'ready', verses } : { status: 'missing' } }),
      () => active && setState({ key, value: { status: 'error' } }),
    );
    return () => {
      active = false;
    };
  }, [chapterCache, translationId, book, chapter, retry, key, cached]);

  const resolved: ChapterState =
    cached !== undefined ? (cached ? { status: 'ready', verses: cached } : { status: 'missing' }) : state.key === key ? state.value : { status: 'loading' };

  // Assim que o capítulo está pronto, prepara anterior e próximo por trás.
  useEffect(() => {
    if (resolved.status !== 'ready') return;
    const prev = neighborChapter(book, chapter, -1);
    const next = neighborChapter(book, chapter, 1);
    if (prev) chapterCache.prefetch(translationId, prev.book, prev.chapter);
    if (next) chapterCache.prefetch(translationId, next.book, next.chapter);
  }, [resolved.status, chapterCache, translationId, book, chapter]);

  return resolved;
}
