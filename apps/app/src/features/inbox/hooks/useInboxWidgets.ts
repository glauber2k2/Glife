import { useMemo } from 'react';

import type { InboxSlice } from '@/shared/widgets';

import { useInboxMaybe } from './InboxData';

const LAST_MAX = 90;

/** null antes da primeira leitura. */
export function useInboxWidgets(): InboxSlice | null {
  const entries = useInboxMaybe()?.entries ?? null;
  return useMemo(() => (entries ? { count: entries.length, last: entries[0]?.text.replace(/\s+/g, ' ').trim().slice(0, LAST_MAX) || null } : null), [entries]);
}
