import { useMemo } from 'react';

import type { TargetSource } from '@/features/links';

import { useNotesDataMaybe } from './NotesData';

/** Notas como alvo de vínculos e avisos ("item não encontrado" restaura pela lixeira das notas); null sem sessão. */
export function useNotesTargetSource(): TargetSource | null {
  const notes = useNotesDataMaybe()?.notes ?? null;
  return useMemo(() => {
    if (!notes) return null;
    return {
      type: 'note',
      table: 'notes',
      noun: 'Esta nota',
      routePrefix: '/nota/',
      href: async (id) => `/nota/${id}`,
      restore: async (id) => void (await notes.restore(id)),
      trashHref: '/lixeira',
      kindLabel: 'Nota',
      title: async (id) => {
        const note = await notes.get(id).catch(() => null);
        return note && note.deleted_at === null ? note.title || 'Sem título' : null;
      },
      search: async (query, limit) => {
        const page = await notes.list({ search: query.trim() || undefined }, { limit });
        return page.items.map((n) => ({ id: n.id, title: n.title || 'Sem título' }));
      },
    };
  }, [notes]);
}
