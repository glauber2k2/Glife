import { instantMs } from '@glife/domain/openfinance';
import { describe, expect, it, vi } from 'vitest';

import { checkPendingBankImports, unseenSince, type PendingRow } from '../src/features/finance/data/bankBackgroundCheck';

const row = (created_at: string, cents = 4390): PendingRow => ({ created_at, amount_cents: cents, direction: 'debit', description_raw: 'PAG*JOSE' });

function setup(o: { rows?: PendingRow[]; last?: string | null; notify?: boolean; signedIn?: boolean } = {}) {
  const state = { last: o.last === undefined ? '2026-11-28T08:00:00.000Z' : o.last };
  const deps = {
    signedIn: async () => o.signedIn ?? true,
    prefs: async () => ({ notify: o.notify ?? true, autoPay: true, learn: true }),
    lastNotified: async () => state.last,
    setLastNotified: vi.fn(async (iso: string) => { state.last = iso; }),
    // Como o PostgREST: compara o timestamp, não o texto.
    fetchPending: vi.fn(async (since: string) => (o.rows ?? []).filter((r) => instantMs(r.created_at) > instantMs(since))),
    bankName: async () => 'Nubank',
    showNow: vi.fn(async () => undefined),
    money: (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',')}`,
  };
  return { deps, state };
}

describe('conferência em segundo plano', () => {
  it('avisa só as movimentações novas desde o último aviso e guarda o ponto', async () => {
    const { deps, state } = setup({ rows: [row('2026-11-28T07:00:00.000Z'), row('2026-11-28T09:00:00.000Z'), row('2026-11-28T10:00:00.000Z')] });
    const out = await checkPendingBankImports(deps);
    expect(out.count).toBe(2);
    expect(deps.showNow).toHaveBeenCalledWith(expect.objectContaining({ title: '2 movimentações do Nubank para revisar', url: '/financas/revisar' }));
    expect(state.last).toBe('2026-11-28T10:00:00.000Z');
  });

  it('uma só: mostra o valor', async () => {
    const { deps } = setup({ rows: [row('2026-11-28T09:00:00.000Z')] });
    await checkPendingBankImports(deps);
    expect(deps.showNow).toHaveBeenCalledWith(expect.objectContaining({ title: 'Compra de R$ 43,90 no Nubank' }));
  });

  it('sem novas não avisa', async () => {
    const { deps } = setup({ rows: [row('2026-11-28T07:00:00.000Z')] });
    expect((await checkPendingBankImports(deps)).count).toBe(0);
    expect(deps.showNow).not.toHaveBeenCalled();
  });

  it('sem sessão ou com avisos desligados não consulta nada', async () => {
    for (const o of [{ signedIn: false }, { notify: false }]) {
      const { deps } = setup({ ...o, rows: [row('2026-11-28T09:00:00.000Z')] });
      await checkPendingBankImports(deps);
      expect(deps.fetchPending).not.toHaveBeenCalled();
      expect(deps.showNow).not.toHaveBeenCalled();
    }
  });

  it('sem ponto de partida: só marca, não avisa a fila antiga', async () => {
    const { deps, state } = setup({ last: null, rows: [row('2026-11-28T09:00:00.000Z')] });
    await checkPendingBankImports(deps);
    expect(deps.showNow).not.toHaveBeenCalled();
    expect(state.last).not.toBeNull();
  });
});

describe('datas em dois formatos', () => {
  it('compara o instante: formato do Postgres (sync) contra o do app', () => {
    const rows = [row('2026-11-28 09:30:00.123+00'), row('2026-11-28 07:00:00+00')];
    const out = unseenSince(rows, '2026-11-28T08:00:00.000Z');
    expect(out.unseen).toHaveLength(1);
    expect(out.newestIso).toBe('2026-11-28T09:30:00.123Z');
  });

  it('último aviso gravado sempre no formato ISO', async () => {
    const { deps, state } = setup({ rows: [row('2026-11-28 10:00:00+00')], last: '2026-11-28 08:00:00+00' });
    await checkPendingBankImports(deps);
    expect(state.last).toBe('2026-11-28T10:00:00.000Z');
    expect(deps.showNow).toHaveBeenCalled();
  });
});
