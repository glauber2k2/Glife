import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';

export function useReadingPosition(book: string, chapter: number, target: number | null, setLast: (book: string, chapter: number, verse?: number | null) => void) {
  const verse = useRef(target);
  useEffect(() => { verse.current = target; }, [target]);
  useFocusEffect(useCallback(() => { setLast(book, chapter, verse.current); }, [book, chapter, target, setLast]));
  return useCallback((next: number) => { verse.current = next; setLast(book, chapter, next); }, [book, chapter, setLast]);
}
