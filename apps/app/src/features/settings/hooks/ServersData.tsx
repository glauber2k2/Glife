// Estado dos servidores (antipausa) para Ajustes › Servidores e para a central de notificações: lê ao entrar, ao voltar ao
// app (no máximo uma vez por hora) e quando a tela abre. Sem resposta, vale a última leitura guardada no aparelho.
import type { NotificationSource } from '@glife/domain/notifications';
import { serverNotifications, type Signal } from '@glife/domain/servers';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import type { ServerSignalsClient, ServerSignalsStore, SignalsOutcome } from '../data/serverSignals';

const REREAD_MS = 60 * 60 * 1000;

interface ServersValue {
  signals: readonly Signal[];
  /** null antes da primeira leitura desta sessão */
  outcome: SignalsOutcome | null;
  notify: boolean;
  setNotify: (on: boolean) => void;
  refresh: () => Promise<void>;
}

const ServersContext = createContext<ServersValue | null>(null);

export function ServersProvider({ client, store, enabled, children }: { client: ServerSignalsClient; store: ServerSignalsStore; enabled: boolean; children: ReactNode }) {
  const [signals, setSignals] = useState<readonly Signal[]>([]);
  const [outcome, setOutcome] = useState<SignalsOutcome | null>(null);
  const [notify, setNotifyState] = useState(true);
  const readAt = useRef(0);
  const running = useRef<Promise<void> | null>(null);

  const refresh = useCallback(() => {
    running.current ??= (async () => {
      const got = await client.read();
      if (got.outcome === 'ok') {
        readAt.current = Date.now();
        setSignals(got.signals);
        await store.saveSignals(got.signals);
      }
      setOutcome(got.outcome);
    })().finally(() => {
      running.current = null;
    });
    return running.current;
  }, [client, store]);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void store.load().then((saved) => {
      if (!active) return;
      setNotifyState(saved.notify);
      setSignals((now) => (now.length ? now : saved.signals));
      void refresh();
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - readAt.current > REREAD_MS) void refresh();
    });
    return () => {
      active = false;
      sub.remove();
    };
  }, [enabled, store, refresh]);

  const setNotify = useCallback(
    (on: boolean) => {
      setNotifyState(on);
      void store.saveNotify(on);
    },
    [store],
  );

  const value = useMemo(() => ({ signals, outcome, notify, setNotify, refresh }), [signals, outcome, notify, setNotify, refresh]);
  return <ServersContext.Provider value={value}>{children}</ServersContext.Provider>;
}

export function useServers(): ServersValue {
  const value = useContext(ServersContext);
  if (!value) throw new Error('useServers fora do ServersProvider');
  return value;
}

/** Só avisa quando o servidor respondeu: celular sem internet por dias não quer dizer servidor parado. */
export function useServersNotifications(now: Date): NotificationSource | null {
  const ctx = useContext(ServersContext);
  const signals = ctx?.signals;
  const on = ctx?.notify && (ctx.outcome === 'ok' || ctx.outcome === 'down');
  return useMemo(() => {
    const items = on && signals ? serverNotifications(signals, now) : [];
    return items.length ? { items, resolve: async () => {} } : null;
  }, [on, signals, now]);
}
