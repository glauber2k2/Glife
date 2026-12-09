import { describe, expect, it } from 'vitest';

import { buildTimeline, homeSummary, type TimelineEntry } from '../src/features/finance/view/timeline';

const e = (id: string, date: string, cents: number, transfer = false): TimelineEntry => ({ id, date, cents, transfer, ref: null });

describe('buildTimeline', () => {
  it('agrupa por dia, marca hoje e soma sem transferências', () => {
    const b = buildTimeline({
      today: '2026-12-04',
      monthEnd: '2026-12-31',
      done: [e('a', '2026-12-02', -2350), e('t', '2026-12-02', -50000, true), e('b', '2026-12-04', -1000)],
      planned: [e('p', '2026-12-10', 520000)],
    });
    expect(b.map((x) => x.kind)).toEqual(['label', 'day', 'today', 'day', 'label', 'day']);
    expect(b[1]).toMatchObject({ kind: 'day', date: '2026-12-02', sum: -2350, planned: false });
    expect(b[3]).toMatchObject({ kind: 'day', date: 'today', sum: -1000 });
    expect(b[4]).toMatchObject({ kind: 'label', label: 'Previstos até 31/12', sum: 520000 });
    expect(b[5]).toMatchObject({ kind: 'day', date: '2026-12-10', planned: true });
  });

  it('dias passados em ordem de data, antigos primeiro', () => {
    const b = buildTimeline({ today: '2026-12-09', monthEnd: '2026-12-31', done: [e('x', '2026-12-05', -1), e('y', '2026-12-01', -1)], planned: [] });
    expect(b.filter((x) => x.kind === 'day').map((x) => (x.kind === 'day' ? x.date : ''))).toEqual(['2026-12-01', '2026-12-05']);
  });

  it('sem nada hoje mostra o vazio', () => {
    expect(buildTimeline({ today: '2026-12-04', monthEnd: '2026-12-31', done: [], planned: [] }).map((x) => x.kind)).toEqual(['label', 'today', 'empty', 'label']);
  });

  it('previsto de hoje ou antes não entra nos previstos futuros', () => {
    const b = buildTimeline({ today: '2026-12-04', monthEnd: '2026-12-31', done: [], planned: [e('h', '2026-12-04', -5)] });
    expect(b.some((x) => x.kind === 'day' && x.planned)).toBe(false);
  });
});

describe('homeSummary', () => {
  it('próximo é o primeiro previsto depois de hoje', () => {
    expect(homeSummary({ today: '2026-12-04', done: [], planned: [e('y', '2026-12-06', -2), e('x', '2026-12-05', -1), e('h', '2026-12-04', -9)] }).next?.id).toBe('x');
  });

  it('soma o realizado e o previsto do mês sem transferências', () => {
    const r = homeSummary({
      today: '2026-12-04',
      done: [e('a', '2026-12-01', 1000), e('t', '2026-12-02', -500, true), e('b', '2026-12-03', -300)],
      planned: [e('p', '2026-12-10', -200), e('q', '2026-12-11', -100, true)],
    });
    expect(r).toMatchObject({ doneNet: 700, doneCount: 3, plannedNet: -200, plannedCount: 2 });
  });

  it('sem previstos, próximo é nulo', () => {
    expect(homeSummary({ today: '2026-12-04', done: [], planned: [] }).next).toBeNull();
  });
});
