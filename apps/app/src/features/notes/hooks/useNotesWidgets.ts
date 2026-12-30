import type { Note } from '@glife/domain/notes';
import { useEffect, useMemo, useState } from 'react';

import { useWidgetChoice, type NotesSlice, type WidgetNote } from '@/shared/widgets';

import { noteExcerpt } from '../components/excerpt';
import { useNotesData } from './NotesData';
import { useNoteList } from './useNoteList';

const RECENT = 5;
const LINE = 90;
const PINNED = 420;

const toWidget = (n: Note, max: number): WidgetNote => ({ id: n.id, title: n.title || 'Sem título', text: noteExcerpt(n.body_md, max), at: n.updated_at });

/** Só com sessão. A nota fixada é a escolhida em "Mostrar no widget" ou a fixada mais recente. null antes da leitura. */
export function useNotesWidgets(): NotesSlice | null {
  const { notes } = useNotesData();
  const choice = useWidgetChoice();
  const recent = useNoteList({ limit: RECENT }).items;
  const pinned = useNoteList({ pinned: true, limit: 1 }).items;
  const id = choice?.note ?? null;
  const [chosen, setChosen] = useState<{ id: string; note: Note | null } | null>(null);
  // Editar a nota muda a lista de recentes, que chama de novo.
  useEffect(() => {
    if (!id) return;
    let active = true;
    notes.get(id).then(
      (note) => active && setChosen({ id, note: note && note.deleted_at === null ? note : null }),
      () => active && setChosen({ id, note: null }),
    );
    return () => {
      active = false;
    };
  }, [notes, id, recent]);
  return useMemo(() => {
    if (!choice || !recent || !pinned || (id && chosen?.id !== id)) return null;
    const pick = (id ? chosen?.note : null) ?? pinned[0];
    return { recent: recent.map((n) => toWidget(n, LINE)), pinned: pick ? toWidget(pick, PINNED) : null };
  }, [choice, recent, pinned, id, chosen]);
}
