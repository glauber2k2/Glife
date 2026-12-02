import type { LocalDb } from '@glife/domain/core';
import type { InboxEntry } from '@glife/domain/inbox';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { createLocalInboxRepository } from '../data/localInboxRepository';
import { createInboxSession } from './inboxSession';

const writes = new WeakMap<LocalDb, Set<() => Promise<void>>>();

function trackWrites(db: LocalDb, stop: () => Promise<void>) {
  const active = writes.get(db) ?? new Set();
  writes.set(db, active);
  active.add(stop);
  return () => { active.delete(stop); };
}

/** A limpeza do PowerSync espera pelos escritores antigos antes de remover os dados deste aparelho. */
export async function drainInboxWrites(db: LocalDb) {
  await Promise.all(Array.from(writes.get(db) ?? [], (stop) => stop()));
}

interface InboxContextValue {
  session: ReturnType<typeof createInboxSession>;
  entries: InboxEntry[] | null;
  entriesError: boolean;
  retryEntries(): void;
}

const InboxContext = createContext<InboxContextValue | null>(null);

export function InboxProvider({ db, userId, children }: { db: LocalDb; userId: string | null; children: ReactNode }) {
  if (userId === null) return children;
  return <InboxScope key={userId} db={db} userId={userId}>{children}</InboxScope>;
}

function InboxScope({ db, userId, children }: { db: LocalDb; userId: string; children: ReactNode }) {
  const [repository] = useState(() => createLocalInboxRepository(db, userId));
  const [session] = useState(() => createInboxSession(repository));
  const [entries, setEntries] = useState<InboxEntry[] | null>(null);
  const [entriesError, setEntriesError] = useState(false);
  const [watchKey, setWatchKey] = useState(0);

  useEffect(() => {
    const untrack = trackWrites(db, () => session.stop());
    const background = AppState.addEventListener('change', (state) => {
      if (state !== 'active') void session.flush();
    });
    return () => {
      background.remove();
      void session.flush().finally(untrack);
    };
  }, [db, session]);

  useEffect(() => repository.watch((items) => {
    setEntries(items);
    setEntriesError(false);
  }, () => setEntriesError(true)), [repository, watchKey]);

  return (
    <InboxContext.Provider value={{ session, entries, entriesError, retryEntries: () => setWatchKey((key) => key + 1) }}>
      {children}
    </InboxContext.Provider>
  );
}

export function useInboxMaybe() {
  return useContext(InboxContext);
}
