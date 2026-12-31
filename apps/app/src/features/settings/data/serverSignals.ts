// Sinais do antipausa: lê `server_signals` no Supabase e guarda a última leitura e a preferência de aviso no aparelho.
// São só horários; nenhum dado pessoal.
import { parseSignals, type Signal } from '@glife/domain/servers';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { KeyValueStorage } from '@/shared/lib/moneyVisibilityStore';

/** missing — o banco ainda não tem o antipausa · down — o servidor respondeu com erro · offline — não deu para falar com ele */
export type SignalsRead = { outcome: 'ok'; signals: Signal[] } | { outcome: 'missing' | 'down' | 'offline' };
export type SignalsOutcome = SignalsRead['outcome'];

export interface ServerSignalsClient {
  read(): Promise<SignalsRead>;
}

export function createServerSignalsClient(supabase: Pick<SupabaseClient, 'rpc'>): ServerSignalsClient {
  return {
    async read() {
      try {
        const { data, error, status } = await supabase.rpc('server_signals');
        if (!error) return { outcome: 'ok', signals: parseSignals(data) };
        if (error.code === 'PGRST202' || status === 404) return { outcome: 'missing' };
        return { outcome: status >= 500 ? 'down' : 'offline' };
      } catch {
        return { outcome: 'offline' };
      }
    },
  };
}

export interface ServerSignalsStore {
  load(): Promise<{ signals: Signal[]; notify: boolean }>;
  saveSignals(signals: readonly Signal[]): Promise<void>;
  saveNotify(on: boolean): Promise<void>;
}

const SIGNALS = 'glife.servers.signals';
const NOTIFY = 'glife.servers.notify';

const parse = (raw: string | null): unknown => {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

/** Falha de armazenamento nunca derruba a tela: só deixa de lembrar. */
export function createServerSignalsStore(storage: KeyValueStorage): ServerSignalsStore {
  const read = (key: string) => storage.getItem(key).catch(() => null);
  const write = (key: string, value: string) => storage.setItem(key, value).catch(() => undefined);
  return {
    async load() {
      const [signals, notify] = await Promise.all([read(SIGNALS), read(NOTIFY)]);
      return { signals: parseSignals(parse(signals)), notify: notify !== 'false' };
    },
    saveSignals: (signals) => write(SIGNALS, JSON.stringify(signals.map((s) => ({ at: s.at.toISOString(), powersync_ok: s.powersyncOk })))),
    saveNotify: (on) => write(NOTIFY, String(on)),
  };
}
