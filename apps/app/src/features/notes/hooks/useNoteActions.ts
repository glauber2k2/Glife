import type { Note, NoteDraft } from '@glife/domain/notes';
import { router } from 'expo-router';
import { RotateCcw, Trash2 } from 'lucide-react-native';
import { useCallback, useRef } from 'react';

import { useToast } from '@/shared/ui';

import { useSplit } from '@/shared/navigation/Split';

import { useNotesData } from './NotesData';
import { seedNote } from './noteSeed';

/** Volta uma tela; se a nota foi aberta direto pelo endereço (sem histórico), cai na lista de Notas. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/notas');
}

/**
 * Origem medida no Início: o motor expande a tela real, sem esperar um contêiner vazio.
 * `note`: a nota que quem abre já tem; o editor entra desenhado em vez de montar tudo no meio do deslize.
 */
export function openNote(id: string, opts: { fresh?: boolean; source?: string; note?: Note } = {}) {
  if (opts.note?.id === id) seedNote(opts.note);
  router.push({
    pathname: '/nota/[id]',
    params: { id, ...(opts.fresh ? { nova: id } : {}), ...(opts.source ? { entrada: 'expandir', origem: opts.source } : {}) },
  });
}

/** Abre a nota ao lado da lista (telas largas) ou na tela dela. */
export function useOpenNote() {
  const select = useSplit('note')?.select;
  return useCallback(
    (id: string, opts: Parameters<typeof openNote>[1] = {}) => {
      if (!select) return openNote(id, opts);
      if (opts.note?.id === id) seedNote(opts.note);
      select(id, { nova: opts.fresh ? id : '' });
    },
    [select],
  );
}

/** Cria a nota e abre o editor; toques repetidos não criam duplicatas. */
export function useCreateNote() {
  const { notes } = useNotesData();
  const open = useOpenNote();
  const busy = useRef(false);
  return useCallback(
    async (draft: NoteDraft) => {
      if (busy.current) return;
      busy.current = true;
      try {
        const note = await notes.create(draft);
        open(note.id, { fresh: true });
      } finally {
        busy.current = false;
      }
    },
    [notes, open],
  );
}

/** Lixeira com "Desfazer": o toast fica por 4 s, inclusive depois de voltar à lista. */
export function useTrashActions() {
  const { notes } = useNotesData();
  const toast = useToast();
  return {
    moveToTrash: useCallback(
      async (id: string) => {
        await notes.remove(id);
        toast({
          message: 'Nota movida para a lixeira',
          icon: Trash2,
          actionLabel: 'Desfazer',
          onAction: () => void notes.restore(id),
        });
      },
      [notes, toast],
    ),
    restore: useCallback(
      async (id: string, onUndo?: () => void) => {
        await notes.restore(id);
        toast({
          message: 'Nota restaurada',
          icon: RotateCcw,
          actionLabel: 'Desfazer',
          onAction: () => void notes.remove(id).then(onUndo),
        });
      },
      [notes, toast],
    ),
  };
}
