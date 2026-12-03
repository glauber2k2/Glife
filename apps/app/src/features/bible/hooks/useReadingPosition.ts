import { useFocusEffect } from 'expo-router';
import { useCallback, useRef } from 'react';

export function useReadingPosition(book: string, chapter: number, target: number | null, setLast: (book: string, chapter: number, verse?: number | null) => void) {
  const position = useRef({ target, verse: target });
  useFocusEffect(useCallback(() => {
    if (position.current.target !== target) position.current = { target, verse: target };
    setLast(book, chapter, position.current.verse);
  }, [book, chapter, target, setLast]));
  return useCallback((next: number) => { position.current.verse = next; setLast(book, chapter, next); }, [book, chapter, setLast]);
}
