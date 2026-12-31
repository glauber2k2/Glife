import { describe, expect, it } from 'vitest';

import { parseSignals, serverHealth, serverNotifications, signalGrid, signalText, type Signal } from '../index.ts';

/** quinta, 31/12/2026, 14:00 no horário do aparelho */
const NOW = new Date(2026, 11, 31, 14, 0);
const ago = (hours: number, powersyncOk = true): Signal => ({ at: new Date(NOW.getTime() - hours * 3_600_000), powersyncOk });

describe('parseSignals', () => {
  it('lê o formato do banco, do mais novo ao mais antigo, e ignora linha torta', () => {
    const got = parseSignals([
      { at: '2026-12-31T06:00:01.123456+00:00', powersync_ok: true },
      { at: '2026-12-31T12:00:01+00:00', powersync_ok: false },
      { at: 'ontem', powersync_ok: true },
      { at: '2026-12-31T12:00:01Z' },
      null,
    ]);
    expect(got.map((s) => [s.at.toISOString(), s.powersyncOk])).toEqual([
      ['2026-12-31T12:00:01.000Z', false],
      ['2026-12-31T06:00:01.123Z', true],
    ]);
  });

  it('resposta que não é lista vira vazio', () => {
    expect(parseSignals({ message: 'x' })).toEqual([]);
    expect(parseSignals(null)).toEqual([]);
  });
});

describe('serverHealth', () => {
  it('sem sinal nenhum: desligado', () => {
    expect(serverHealth([], NOW)).toEqual({
      overall: 'off',
      supabase: { state: 'off', lastAt: null },
      powersync: { state: 'off', lastAt: null },
    });
  });

  it('até 48 h está ativo; passou disso, atrasado', () => {
    expect(serverHealth([ago(48)], NOW).overall).toBe('active');
    expect(serverHealth([ago(48.01)], NOW).overall).toBe('late');
  });

  it('uma falha recente do PowerSync não derruba o estado, e a hora é a do último que respondeu', () => {
    const h = serverHealth([ago(1, false), ago(7)], NOW);
    expect(h.overall).toBe('active');
    expect(h.powersync.lastAt).toEqual(ago(7).at);
    expect(h.supabase.lastAt).toEqual(ago(1).at);
  });

  it('só o PowerSync parado', () => {
    const h = serverHealth([ago(1, false), ago(50)], NOW);
    expect([h.overall, h.supabase.state, h.powersync.state]).toEqual(['late', 'active', 'late']);
  });

  it('PowerSync que nunca respondeu: espera, e depois de 48 h está atrasado', () => {
    expect(serverHealth([ago(1, false)], NOW).powersync).toEqual({ state: 'waiting', lastAt: null });
    expect(serverHealth([ago(1, false), ago(49, false)], NOW).powersync).toEqual({ state: 'late', lastAt: null });
  });
});

describe('signalGrid', () => {
  it('7 dias, hoje por último, 4 períodos', () => {
    const grid = signalGrid([], NOW);
    expect(grid.map((d) => d.label)).toEqual(['Sex', 'Sáb', 'Dom', 'Seg', 'Ter', 'Qua', 'Qui']);
    expect(grid.every((d) => d.cells.length === 4)).toBe(true);
    expect(grid.flatMap((d) => d.cells).every((c) => c === 'none')).toBe(true);
  });

  it('marca o que veio, o que veio pela metade e o que faltou; antes do primeiro e depois de agora fica vazio', () => {
    const at = (day: number, hour: number, ok = true): Signal => ({ at: new Date(2026, 11, day, hour), powersyncOk: ok });
    const grid = signalGrid([at(31, 9), at(31, 3, false), at(30, 21), at(30, 9)], NOW);
    expect(grid[5]!.cells).toEqual(['none', 'ok', 'missing', 'ok']);
    expect(grid[6]!.cells).toEqual(['partial', 'ok', 'none', 'none']);
  });
});

describe('signalText', () => {
  it.each([
    [new Date(2026, 11, 31, 13, 0), 'hoje às 13:00'],
    [new Date(2026, 11, 30, 7, 5), 'ontem às 07:05'],
    [new Date(2026, 11, 28, 13, 0), '28/12 às 13:00'],
  ])('%s', (at, want) => expect(signalText(at, NOW)).toBe(want));
});

describe('serverNotifications', () => {
  it('nada a avisar com tudo ativo ou com o vigia ainda desligado', () => {
    expect(serverNotifications([], NOW)).toEqual([]);
    expect(serverNotifications([ago(3)], NOW)).toEqual([]);
  });

  it('os dois sem sinal: um aviso só, desde a hora em que passou de 48 h', () => {
    const [n, ...rest] = serverNotifications([ago(50)], NOW);
    expect(rest).toEqual([]);
    expect(n).toMatchObject({ module: 'servers', title: 'Servidores sem sinal', at: ago(2).at, route: '/ajustes/servidores' });
  });

  it('só o PowerSync, mesmo que ele nunca tenha respondido', () => {
    expect(serverNotifications([ago(1, false), ago(50)], NOW)[0]).toMatchObject({ title: 'PowerSync sem sinal', at: ago(2).at });
    expect(serverNotifications([ago(1, false), ago(60, false)], NOW)[0]).toMatchObject({ title: 'PowerSync sem sinal', at: ago(12).at });
  });

  it('o id não muda entre leituras (o "visto até" continua valendo)', () => {
    const later = new Date(NOW.getTime() + 60_000);
    expect(serverNotifications([ago(50)], later)[0]!.id).toBe(serverNotifications([ago(50)], NOW)[0]!.id);
  });
});
