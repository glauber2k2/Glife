import type { LinksRepository } from '@glife/domain/links';
import type { Note, NotePatch, NotesRepository } from '@glife/domain/notes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { noteSaveQueue } from '../data/noteSaveQueue';
import { clearNoteSeed, noteSeed } from './noteSeed';

const SAVE_DELAY_MS = 600;

export function useNoteDraft(notes: NotesRepository, links: LinksRepository, id: string, isNew: boolean) {
  const queue = useMemo(() => noteSaveQueue(notes, links, id), [notes, links, id]);
  const [state, setState] = useState(queue.state);
  // A semente da lista só desenha a primeira pintura; `latest` (o que aceita edição) espera a leitura gravada.
  const [note, setNote] = useState<Note | null | undefined>(() => {
    const seed = noteSeed(id);
    return seed && { ...seed, ...queue.draft };
  });
  const [readError, setReadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [linkVersion, setLinkVersion] = useState(0);
  const latest = useRef<Note | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const removed = useRef(false);

  useEffect(() => queue.subscribe(() => {
    setState(queue.state);
    if (queue.state === 'saved') {
      setLinkVersion((v) => v + 1);
    } else if (latest.current) {
      latest.current = { ...latest.current, ...queue.draft };
      setNote(latest.current);
    }
  }), [queue]);

  useEffect(() => clearNoteSeed(id), [id]);

  useEffect(() => {
    let active = true;
    void (async () => {
      // Fecha uma escrita da instância anterior antes de ler. Se falhou,
      // o patch em memória tem precedência e pode ser salvo de novo.
      await queue.flush();
      const stored = await notes.get(id);
      if (!active) return;
      latest.current = stored && { ...stored, ...queue.draft };
      setNote(latest.current);
    })().catch(() => { if (active) setReadError(true); });
    return () => { active = false; };
  }, [queue, notes, id, attempt]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    return queue.flush();
  }, [queue]);

  const currentBody = useCallback(() => latest.current?.body_md ?? '', []);
  /** Estável: a nota gravada já foi lida (a semente da lista não aceita edição). */
  const loaded = useCallback(() => latest.current !== null, []);

  const schedule = (patch: NotePatch) => {
    if (!latest.current || removed.current) return;
    queue.add(patch);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
    void queue.finishEditing(notes, id, isNew && !removed.current).catch(() => {});
  }, [notes, id, isNew, queue]);

  const retryRead = () => {
    setReadError(false);
    setAttempt((n) => n + 1);
  };
  return { note, loaded, state, schedule, currentBody, flush, linkVersion, markRemoved: () => { removed.current = true; }, readError, retryRead };
}
