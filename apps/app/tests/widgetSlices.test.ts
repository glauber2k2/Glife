import { newEvent, newReminder } from '@glife/domain/agenda';
import { RepositoryError } from '@glife/domain/core';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/shared/ui', () => ({ makeStyles: () => () => ({}) }));
vi.mock('expo-router', () => ({ router: {} }));
vi.mock('react-native', () => ({ View: 'View' }));
vi.mock('@/features/bible/hooks/BibleData', () => ({}));
vi.mock('@/features/bible/hooks/useChapter', () => ({}));

import { agendaSlice } from '@/features/agenda/components/agendaWidgets';
import { lastSlice, planSlice, verseSlice } from '@/features/bible/components/bibleWidgets';
import { investmentsSlice, shoppingSlice } from '@/features/finance/components/financeWidgets';
import { deliver, type WidgetActions } from '@/features/today/widgetQueue';
import type { QueuedAction } from '@/shared/widgets/store';

const USER = '00000000-0000-4000-8000-000000000001';
const TODAY = '2026-12-30';

describe('agenda', () => {
  const event = newEvent({ title: 'Dentista', start_date: TODAY, start_time: '14:30', location: 'Centro' } as never, USER);
  const once = newReminder({ title: 'Condomínio', start_date: '2026-12-28', time: '16:00' } as never, USER);
  const daily = newReminder({ title: 'Remédio', start_date: '2026-12-01', time: '08:00', frequency: 'daily' } as never, USER);
  const s = agendaSlice({ events: [event], reminders: [once, daily] }, { date: TODAY, time: '00:00' });

  it('atrasado vem primeiro e fica; o que se repete aparece nos próximos dias e não fica', () => {
    expect(s.items[0]).toMatchObject({ title: 'Condomínio', date: '2026-12-28', stays: true });
    const pills = s.items.filter((i) => i.title === 'Remédio');
    expect(pills).toHaveLength(15);
    expect(pills.every((i) => !i.stays)).toBe(true);
    expect(pills[0]!.notice).toBe(`reminder:${daily.id}:${TODAY}`);
  });
  it('calendário marca só evento', () => expect(s.busy).toEqual([TODAY]));
});

describe('Bíblia', () => {
  it('um versículo por dia; capítulo que não abre fica de fora', async () => {
    const read = vi.fn(async (book: string) => (book === 'PSA' ? null : Array.from({ length: 180 }, (_, i) => ` v${i + 1} `)));
    const v = await verseSlice(TODAY, 'BLIVRE', read);
    expect(v.length).toBeGreaterThan(20);
    expect(v.length).toBeLessThan(31);
    expect(v[0]!.text).toMatch(/^v\d+$/);
    expect(v[0]!.ref).toContain('BLIVRE');
  });
  it('onde parou', () => {
    expect(lastSlice({ book: 'JHN', chapter: 3, verse: 18 }, 36)).toEqual({ title: 'João 3', verse: 18, progress: 0.5, href: '/biblia/JHN/3?v=18' });
    expect(lastSlice(null, null)).toBeNull();
  });
  it('plano dia a dia, com o que falta e quanto anda', () => {
    const plan = { id: USER, name: 'Plano', groups: [], ranges: [{ from: 'PSA.1', to: 'PSA.4' }], days: 4, weekdays: [0, 1, 2, 3, 4, 5, 6], start_date: TODAY, pauses: [], completed_at: null };
    const make = (extra: object, reads: object[] = []) => [{ plan: { ...plan, ...extra }, reads }] as never;
    const days = planSlice(make({}, [{ ref: 'PSA.1', read_on: TODAY }]), TODAY);
    expect(days[0]).toMatchObject({ date: TODAY, n: 1, total: 4, done: true, unread: [], progress: 0.25, gain: 0 });
    expect(days[1]).toMatchObject({ date: '2026-12-31', n: 2, done: false, unread: ['PSA.2'], gain: 0.25, href: `/biblia/PSA/2?plano=${USER}` });
    expect(planSlice(make({ completed_at: '2026-12-30T00:00:00Z' }), TODAY)).toEqual([]);
    expect(planSlice(make({ pauses: [{ from: TODAY, to: null }] }), TODAY)).toEqual([]);
  });
});

describe('compras e investimentos', () => {
  const list = (id: string, at: string) => ({ id, name: id, updated_at: at });
  const item = (id: string, l: string, at: string, o = {}) => ({ id, list_id: l, name: id, quantity: 1, in_cart: false, updated_at: at, ...o });
  it('mostra a lista em uso, mesmo toda marcada; vazia só se não houver outra', () => {
    const s = shoppingSlice({ lists: [list('a', '1'), list('b', '9'), list('c', '2')], items: [item('x', 'a', '5', { in_cart: true, quantity: 2 }), item('y', 'c', '3')] } as never);
    expect(s.list).toEqual({ id: 'a', name: 'a', items: [{ id: 'x', name: 'x × 2', on: true }] });
    expect(shoppingSlice({ lists: [], items: [] }).list).toBeNull();
  });
  it('linha enxuta que termina no resultado do mês', () => {
    const pct = Array.from({ length: 90 }, (_, i) => i / 1000);
    const p = investmentsSlice(100, 1, pct).portfolio!;
    expect(p.line).toHaveLength(32);
    expect(p.line.at(-1)).toBe(p.monthPct);
    expect(investmentsSlice(0, 0, []).portfolio).toBeNull();
    expect(investmentsSlice(5, 1, []).portfolio).toEqual({ totalCents: 5, monthPct: 0, line: [] });
  });
});

describe('fila dos widgets', () => {
  const q: QueuedAction = { uid: 'u', owner: 'eu', at: '', action: { type: 'item', id: USER, on: true } };
  const actions = (setInCart: WidgetActions['setInCart']) => ({ setInCart }) as WidgetActions;
  it('banco ocupado: tenta depois; item excluído: descarta e avisa', async () => {
    const failed = vi.fn();
    expect(await deliver(q, actions(async () => undefined), failed)).toBe(true);
    expect(await deliver(q, actions(() => Promise.reject(new RepositoryError('unavailable'))), failed)).toBe(false);
    expect(failed).not.toHaveBeenCalled();
    expect(await deliver(q, actions(() => Promise.reject(new RepositoryError('not_found'))), failed)).toBe(true);
    expect(failed).toHaveBeenCalledTimes(1);
  });
  it('escrita na janela: leva o id escolhido no widget', async () => {
    const on = { addItem: vi.fn(async () => undefined), capture: vi.fn(async () => undefined) } as unknown as WidgetActions;
    await deliver({ ...q, action: { type: 'add', listId: 'l', id: 'i', name: 'Café' } }, on, vi.fn());
    await deliver({ ...q, action: { type: 'capture', id: 'c', text: 'Oi' } }, on, vi.fn());
    expect(on.addItem).toHaveBeenCalledWith('l', 'i', 'Café');
    expect(on.capture).toHaveBeenCalledWith('c', 'Oi');
  });
});
