import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

import { createServerSignalsClient, createServerSignalsStore } from '../src/features/settings/data/serverSignals';
import { allowsBackGesture } from '../src/shared/navigation/routeMotion';

const client = (reply: unknown) => {
  const calls: string[] = [];
  const rpc = async (fn: string) => {
    calls.push(fn);
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { calls, client: createServerSignalsClient({ rpc } as unknown as Pick<SupabaseClient, 'rpc'>) };
};
const at = '2026-12-31T12:00:00.000Z';

describe('leitura dos sinais', () => {
  it('lê a função do banco', async () => {
    const c = client({ data: [{ at: '2026-12-31T12:00:00+00:00', powersync_ok: true }], error: null, status: 200 });
    expect(await c.client.read()).toEqual({ outcome: 'ok', signals: [{ at: new Date(at), powersyncOk: true }] });
    expect(c.calls).toEqual(['server_signals']);
  });

  it.each([
    ['banco ainda sem o antipausa', { data: null, error: { code: 'PGRST202' }, status: 404 }, 'missing'],
    ['servidor com erro ou pausado', { data: null, error: { code: '' }, status: 540 }, 'down'],
    ['sem rede', { data: null, error: { code: '' }, status: 0 }, 'offline'],
    ['exceção', new TypeError('fetch'), 'offline'],
  ])('%s', async (_name, reply, outcome) => {
    expect(await client(reply).client.read()).toEqual({ outcome });
  });
});

function memory(fail = false) {
  const m = new Map<string, string>();
  return {
    m,
    getItem: async (k: string) => { if (fail) throw new Error('x'); return m.get(k) ?? null; },
    setItem: async (k: string, v: string) => { if (fail) throw new Error('x'); m.set(k, v); },
  };
}

describe('cópia e preferência no aparelho', () => {
  it('padrão: sem sinais e com aviso ligado', async () => {
    expect(await createServerSignalsStore(memory()).load()).toEqual({ signals: [], notify: true });
  });

  it('guarda e lê de volta', async () => {
    const s = createServerSignalsStore(memory());
    const signals = [{ at: new Date(at), powersyncOk: false }];
    await s.saveSignals(signals);
    await s.saveNotify(false);
    expect(await s.load()).toEqual({ signals, notify: false });
  });

  it('conteúdo estragado ou armazenamento com defeito não quebra', async () => {
    const mem = memory();
    mem.m.set('glife.servers.signals', '{lixo');
    expect(await createServerSignalsStore(mem).load()).toEqual({ signals: [], notify: true });
    const broken = createServerSignalsStore(memory(true));
    await expect(broken.saveSignals([])).resolves.toBeUndefined();
    expect(await broken.load()).toEqual({ signals: [], notify: true });
  });
});

it('a tela Servidores aceita o gesto de voltar', () => {
  expect(allowsBackGesture('ajustes/servidores')).toBe(true);
});
