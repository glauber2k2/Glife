import type { LinksRepository } from '@glife/domain/links';
import type { Note, NotePatch, NotesRepository } from '@glife/domain/notes';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { noteSaveQueue } from '../data/noteSaveQueue';

const SAVE_DELAY_MS = 600;

export function useNoteDraft(notes: NotesRepository, links: LinksRepository, id: string, isNew: boolean) {
  const queue = useMemo(() => noteSaveQueue(notes, links, id), [notes, links, id]);
  const [state, setState] = useState(queue.state);
  const [note, setNote] = useState<Note | null>();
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

  const schedule = (patch: NotePatch) => {
    if (!latest.current || removed.current) return;
    queue.add(patch);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  useEffect(() => () => {
    const draft = latest.current;
    const discardEmpty = isNew && draft && !draft.title.trim() && !draft.body_md.trim() && !removed.current;
    void flush().then(async (saved) => {
      if (saved && discardEmpty) {
        const current = await notes.get(id);
        if (current && !current.title.trim() && !current.body_md.trim()) await notes.remove(id);
      }
    }).catch(() => {});
  }, [notes, id, isNew, flush]);

  const retryRead = () => {
    setReadError(false);
    setAttempt((n) => n + 1);
  };
  return { note, state, schedule, currentBody, flush, linkVersion, markRemoved: () => { removed.current = true; }, readError, retryRead };
}
