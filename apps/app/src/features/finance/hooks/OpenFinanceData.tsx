// Dados do Open Finance no app: conexões, contas ligadas, a fila "Para revisar", os pagos sozinhos dos últimos 7 dias
// e as regras de categoria. Relê tudo a cada mudança (tabelas pequenas; a fila chega pelo sync).
import type { LocalDb } from '@glife/domain/core';
import type { BankAccountLink, BankConnection, BankImport, MerchantRule, OpenFinanceRepository } from '@glife/domain/openfinance';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { createLocalOpenFinance } from '../data/localOpenFinance';
import type { OpenFinanceClient } from '../data/edgeOpenFinanceClient';
import { DEFAULT_OPEN_FINANCE_PREFS, type OpenFinancePrefs, type OpenFinancePrefsStore } from '../data/openFinancePrefs';

export interface OpenFinanceSnapshot {
  connections: BankConnection[];
  links: BankAccountLink[];
  pending: BankImport[];
  recentAuto: BankImport[];
  rules: MerchantRule[];
}

export interface OpenFinanceState extends OpenFinanceSnapshot {
  repo: OpenFinanceRepository;
  client: OpenFinanceClient | null;
  loaded: boolean;
  prefs: OpenFinancePrefs;
  setPrefs: (next: OpenFinancePrefs) => void;
  prefsStore: OpenFinancePrefsStore | null;
}

const AUTO_WINDOW_MS = 7 * 86_400_000;
const EMPTY: OpenFinanceSnapshot = { connections: [], links: [], pending: [], recentAuto: [], rules: [] };
const OpenFinanceContext = createContext<OpenFinanceState | null>(null);

export function OpenFinanceProvider({ db, userId, client, prefsStore = null, children }: {
  db: LocalDb;
  userId: string | null;
  client: OpenFinanceClient | null;
  prefsStore?: OpenFinancePrefsStore | null;
  children: ReactNode;
}) {
  const repo = useMemo(() => (userId ? createLocalOpenFinance(db, userId) : null), [db, userId]);
  const [snap, setSnap] = useState<{ repo: OpenFinanceRepository; data: OpenFinanceSnapshot } | null>(null);
  const [prefs, setPrefsState] = useState<OpenFinancePrefs>(DEFAULT_OPEN_FINANCE_PREFS);
  useEffect(() => {
    let active = true;
    void prefsStore?.load().then((p) => {
      if (active) setPrefsState(p);
    });
    return () => {
      active = false;
    };
  }, [prefsStore]);
  const setPrefs = useCallback(
    (next: OpenFinancePrefs) => {
      setPrefsState(next);
      void prefsStore?.save(next);
    },
    [prefsStore],
  );

  useEffect(() => {
    if (!repo) return;
    let active = true;
    const read = async () => {
      const since = new Date(Date.now() - AUTO_WINDOW_MS).toISOString();
      const [connections, links, pending, recentAuto, rules] = await Promise.all([repo.connections(), repo.links(), repo.pending(), repo.recentAuto(since), repo.rules()]);
      if (active) setSnap({ repo, data: { connections, links, pending, recentAuto, rules } });
    };
    const stop = repo.watch(
      () => void read().catch((e) => console.warn('Falha ao ler o Open Finance', e)),
      (e) => console.warn('Falha ao observar o Open Finance', e),
    );
    return () => {
      active = false;
      stop();
    };
  }, [repo]);

  const value = useMemo<OpenFinanceState | null>(() => {
    if (!repo) return null;
    const data = snap && snap.repo === repo ? snap.data : EMPTY;
    return { ...data, repo, client, loaded: !!snap && snap.repo === repo, prefs, setPrefs, prefsStore };
  }, [repo, snap, client, prefs, setPrefs, prefsStore]);
  return <OpenFinanceContext.Provider value={value}>{children}</OpenFinanceContext.Provider>;
}

/** null sem sessão. */
export function useOpenFinance(): OpenFinanceState | null {
  return useContext(OpenFinanceContext);
}
