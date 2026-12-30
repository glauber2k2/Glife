import { describe, expect, it } from 'vitest';

import { advance, kick, newQueueEntry, nextEntry, retryDelayMs, wakeIn, type QueueEntry, type QueuePause } from '../index.ts';

const now = new Date('2026-12-29T15:00:00.000Z');
const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
const entry = (over: Partial<QueueEntry> = {}): QueueEntry => ({ ...newQueueEntry('foto-1', now), ...over });
const none: ReadonlySet<string> = new Set();

describe('espera entre tentativas', () => {
  it.each([[1, 5_000], [2, 10_000], [3, 20_000], [20, 900_000], [5_000, 900_000]])('tentativa %i espera %i ms', (n, ms) => {
    expect(retryDelayMs(n)).toBe(ms);
  });
});

describe('o que cada resultado faz com a foto', () => {
  it('enviada passa a confirmar; confirmada ou excluída sai da fila', () => {
    expect(advance(entry(), 'uploaded', now)).toMatchObject({ step: 'confirm', next_at: at(0), pause: null });
    expect(advance(entry({ step: 'confirm' }), 'confirmed', now)).toBeNull();
    expect(advance(entry(), 'gone', now)).toBeNull();
  });

  it('sem rede soma uma tentativa e adia, no mesmo passo', () => {
    expect(advance(entry({ step: 'confirm', attempts: 1 }), 'retry', now)).toMatchObject({ step: 'confirm', attempts: 2, next_at: at(10_000) });
  });

  it('endereço vencido pede outro na hora', () => {
    expect(advance(entry({ step: 'confirm' }), 'expired', now)).toMatchObject({ step: 'upload', next_at: at(0), pause: null });
  });

  it('endereço recusado sem parar não vira envio em laço', () => {
    let e = entry();
    for (let i = 0; i < 4; i++) {
      e = advance(e, 'uploaded', now)!;
      e = advance(e, 'expired', now)!;
    }
    expect(Date.parse(e.next_at) - now.getTime()).toBeGreaterThanOrEqual(10_000);
  });

  it.each([['auth', 'auth'], ['no_space', 'space'], ['rejected', 'rejected']] as const)('%s pausa por %s', (outcome, pause) => {
    expect(advance(entry(), outcome, now)?.pause).toBe(pause);
  });
});

describe('o que destrava a fila', () => {
  const waiting = entry({ id: 'espera', attempts: 5, next_at: at(80_000) });
  const paused = (pause: QueuePause) => entry({ id: pause, pause });
  const all = [waiting, paused('auth'), paused('space'), paused('rejected')];
  const ids = (list: QueueEntry[]) => list.map((e) => e.id);

  it.each([
    ['timer', []],
    ['online', ['espera']],
    ['foreground', ['espera', 'space']],
    ['session', ['auth']],
    ['space', ['space']],
    ['manual', ['espera', 'auth', 'space', 'rejected']],
  ] as const)('%s', (reason, expected) => {
    const changed = kick(all, reason, now);
    expect(ids(changed)).toEqual(expected);
    for (const e of changed) expect(e).toMatchObject({ pause: null, next_at: at(0) });
  });

  it('"Tentar de novo" recomeça a contagem', () => {
    expect(kick([waiting], 'manual', now)[0]!.attempts).toBe(0);
  });
});

describe('qual foto vai agora', () => {
  it('a mais antiga, pulando a lixeira, as pausadas e as que esperam', () => {
    const a = entry({ id: 'a', created_at: at(-4) });
    const b = entry({ id: 'b', created_at: at(-3), pause: 'rejected' });
    const c = entry({ id: 'c', created_at: at(-2), next_at: at(5_000) });
    const d = entry({ id: 'd', created_at: at(-1) });
    expect(nextEntry([d, c, b, a], none, now)?.id).toBe('a');
    expect(nextEntry([d, c, b, a], new Set(['a']), now)?.id).toBe('d');
    expect(nextEntry([c, b], none, now)).toBeNull();
  });

  it('avisa em quanto tempo acordar', () => {
    expect(wakeIn([entry({ next_at: at(9_000) }), entry({ id: 'x', next_at: at(4_000) })], none, now)).toBe(4_000);
    expect(wakeIn([entry()], none, now)).toBe(0);
    expect(wakeIn([entry({ pause: 'space' })], none, now)).toBeNull();
    expect(wakeIn([entry()], new Set(['foto-1']), now)).toBeNull();
  });

  it('relógio atrasado não deixa a foto dormindo até a hora antiga', () => {
    const tomorrow = entry({ next_at: at(86_400_000) });
    expect(kick([tomorrow], 'foreground', now)[0]!.next_at).toBe(at(0));
    expect(wakeIn([tomorrow], none, now)).toBeLessThanOrEqual(900_000);
    expect(nextEntry([tomorrow], none, now)?.id).toBe('foto-1');
  });
});
