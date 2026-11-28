import { describe, expect, it } from 'vitest';

import { DEFAULT_OPEN_FINANCE_PREFS, createOpenFinancePrefsStore, parseOpenFinancePrefs } from '../src/features/finance/data/openFinancePrefs';

function memory(fail = false) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: async (k: string) => { if (fail) throw new Error('x'); return m.get(k) ?? null; },
    setItem: async (k: string, v: string) => { if (fail) throw new Error('x'); m.set(k, v); },
    removeItem: async (k: string) => { m.delete(k); },
  };
}

describe('preferências do Open Finance (aparelho)', () => {
  it('padrão: tudo ligado', async () => {
    expect(await createOpenFinancePrefsStore(memory()).load()).toEqual({ notify: true, autoPay: true, learn: true });
    expect(DEFAULT_OPEN_FINANCE_PREFS).toEqual({ notify: true, autoPay: true, learn: true });
  });

  it('guarda e lê de volta', async () => {
    const s = createOpenFinancePrefsStore(memory());
    await s.save({ notify: false, autoPay: true, learn: false });
    expect(await s.load()).toEqual({ notify: false, autoPay: true, learn: false });
  });

  it('valor estranho no armazenamento vira o padrão daquele campo', () => {
    expect(parseOpenFinancePrefs('{"notify":"sim","autoPay":false}')).toEqual({ notify: true, autoPay: false, learn: true });
    expect(parseOpenFinancePrefs('lixo')).toEqual(DEFAULT_OPEN_FINANCE_PREFS);
  });

  it('lista de "não pagar de novo" e último aviso', async () => {
    const s = createOpenFinancePrefsStore(memory());
    await s.addNoAuto('a');
    await s.addNoAuto('a');
    await s.addNoAuto('b');
    expect(await s.noAuto()).toEqual(['a', 'b']);
    await s.setLastNotified('2026-11-28T10:00:00.000Z');
    expect(await s.lastNotified()).toBe('2026-11-28T10:00:00.000Z');
  });

  it('falha de armazenamento não derruba', async () => {
    const s = createOpenFinancePrefsStore(memory(true));
    expect(await s.load()).toEqual(DEFAULT_OPEN_FINANCE_PREFS);
    await expect(s.save(DEFAULT_OPEN_FINANCE_PREFS)).resolves.toBeUndefined();
    expect(await s.noAuto()).toEqual([]);
  });
});
