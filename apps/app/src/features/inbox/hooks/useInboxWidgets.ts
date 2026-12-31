import { RepositoryError } from '@glife/domain/core';
import { useMemo } from 'react';

import { captureLine, type InboxSlice } from '@/shared/widgets';

import { useInboxMaybe } from './InboxData';

/** null antes da primeira leitura. */
export function useInboxWidgets(): InboxSlice | null {
  const entries = useInboxMaybe()?.entries ?? null;
  return useMemo(() => (entries ? { count: entries.length, last: captureLine(entries[0]?.text ?? '') } : null), [entries]);
}

/** Guarda o que foi escrito no widget. null sem sessão. */
export function useCaptureFromWidget(): ((id: string, text: string) => Promise<void>) | null {
  const session = useInboxMaybe()?.session ?? null;
  return useMemo(
    () =>
      session &&
      (async (id, text) => {
        if (!(await session.capture({ id, text }))) throw new RepositoryError('unavailable');
      }),
    [session],
  );
}
