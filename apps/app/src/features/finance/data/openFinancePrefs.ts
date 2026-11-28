// Preferências do Open Finance neste aparelho (não sincronizam: quem avisa e paga sozinho é o aparelho) e a hora do
// último aviso. A trava "não pagar sozinho de novo" fica na própria fila (bank_imports.auto_skip), valendo em todo aparelho.
import type { KeyValueStorage } from '@/shared/lib/moneyVisibilityStore';

export interface OpenFinancePrefs {
  /** avisar movimentações novas */
  notify: boolean;
  /** marcar previstos como pagos sozinho */
  autoPay: boolean;
  /** lembrar a categoria por estabelecimento (padrão do interruptor no formulário) */
  learn: boolean;
}

export const DEFAULT_OPEN_FINANCE_PREFS: OpenFinancePrefs = { notify: true, autoPay: true, learn: true };

const KEY = 'glife.openfinance.prefs';
const LAST = 'glife.openfinance.lastnotified';

export function parseOpenFinancePrefs(raw: string | null): OpenFinancePrefs {
  let v: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') v = parsed as Record<string, unknown>;
  } catch {
    // padrão
  }
  const pick = (k: keyof OpenFinancePrefs) => (typeof v[k] === 'boolean' ? (v[k] as boolean) : DEFAULT_OPEN_FINANCE_PREFS[k]);
  return { notify: pick('notify'), autoPay: pick('autoPay'), learn: pick('learn') };
}

export interface OpenFinancePrefsStore {
  load(): Promise<OpenFinancePrefs>;
  save(p: OpenFinancePrefs): Promise<void>;
  lastNotified(): Promise<string | null>;
  setLastNotified(iso: string): Promise<void>;
}

const safe = async <T,>(fn: () => Promise<T>, fallback: T): Promise<T> => {
  try {
    return await fn();
  } catch {
    return fallback;
  }
};

export function createOpenFinancePrefsStore(storage: KeyValueStorage): OpenFinancePrefsStore {
  return {
    load: () => safe(async () => parseOpenFinancePrefs(await storage.getItem(KEY)), DEFAULT_OPEN_FINANCE_PREFS),
    save: (p) => safe(() => storage.setItem(KEY, JSON.stringify(p)), undefined),
    lastNotified: () => safe(() => storage.getItem(LAST), null),
    setLastNotified: (iso) => safe(() => storage.setItem(LAST, iso), undefined),
  };
}
