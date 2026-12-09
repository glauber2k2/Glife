import type { LocalDb } from '@glife/domain/core';
import { trashCutoff, type NoteFoldersRepository, type NotesRepository } from '@glife/domain/notes';
import type { SearchSource } from '@glife/domain/search';
import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';

import type { KeyValueStorage } from '@/shared/ui/theme/preferenceStore';

import { migrateLegacyLinks } from '../data/legacyLinkMigration';
import { createLocalNoteFoldersRepository, createLocalNotesRepository } from '../data/localNotesRepository';
import { createFoldersSearchSource, createNotesSearchSource } from '../data/notesSearch';

interface NotesData {
  notes: NotesRepository;
  folders: NoteFoldersRepository;
  /** fontes da busca universal (notas e pastas) */
  search: SearchSource[];
}

const NotesDataContext = createContext<NotesData | null>(null);
const NO_SOURCES: SearchSource[] = [];
/** Links das notas já no formato `[[tipo:ref]]` neste aparelho (por conta). */
const LINKS_V2_KEY = 'notes.links.v2';

/** Composto na raiz: o banco local e o dono da sessão. Sem sessão, não há repositório. */
export function NotesProvider({ db, userId, storage, children }: { db: LocalDb; userId: string | null; storage?: KeyValueStorage; children: ReactNode }) {
  const value = useMemo(() => {
    if (!userId) return null;
    const notes = createLocalNotesRepository(db, userId);
    const folders = createLocalNoteFoldersRepository(db, userId);
    return { notes, folders, search: [createNotesSearchSource(db, notes), createFoldersSearchSource(folders)] };
  }, [db, userId]);
  // Ao iniciar a sessão: o que está na lixeira há mais de 30 dias é apagado de vez (o DELETE sincroniza).
  useEffect(() => {
    if (value) void value.notes.purgeTrash(trashCutoff()).catch((e) => console.warn('Falha ao limpar a lixeira', e));
  }, [value]);
  // Uma vez por aparelho e conta: converte os links antigos (`[[Título]]`, `[[Jo 3:16]]`) para `[[tipo:ref]]`.
  useEffect(() => {
    if (!value || !storage || !userId) return;
    const key = `${LINKS_V2_KEY}:${userId}`;
    void (async () => {
      if (await storage.getItem(key)) return;
      // Aparelho sem notas ainda (sync não trouxe): tenta de novo na próxima abertura.
      const { scanned } = await migrateLegacyLinks(value.notes);
      if (scanned > 0) await storage.setItem(key, '1');
    })().catch((e) => console.warn('Falha ao converter os links das notas', e));
  }, [value, storage, userId]);
  return <NotesDataContext.Provider value={value}>{children}</NotesDataContext.Provider>;
}

export function useNotesData(): NotesData {
  const ctx = useContext(NotesDataContext);
  if (!ctx) throw new Error('useNotesData precisa de <NotesProvider> com sessão ativa');
  return ctx;
}

/** Fontes de busca de notas e pastas; vazio sem sessão. */
export function useNotesSearchSources(): SearchSource[] {
  return useContext(NotesDataContext)?.search ?? NO_SOURCES;
}

/** Como `useNotesData`, mas null sem sessão (para o que a raiz compõe). */
export function useNotesDataMaybe(): NotesData | null {
  return useContext(NotesDataContext);
}
