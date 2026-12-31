import { beforeEach, describe, expect, it, vi } from 'vitest';

import { applyAction, keepOrder, parseAction, type WidgetAction } from '@/shared/widgets/actions';
import { SNAPSHOT_VERSION, parseSnapshot, type AgendaWidgetItem, type WidgetPlanDay, type WidgetSnapshot } from '@/shared/widgets/snapshot';
import { createWidgetStore, type WidgetStorage } from '@/shared/widgets/store';
import { dayView, dietView, editedOn, investmentsView, mealView, monthView, nextItems, photoView, planView, shoppingView, untilText, verseView } from '@/shared/widgets/views';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const NOW = { date: '2026-12-30', time: '13:45' };
const item = (o: Partial<AgendaWidgetItem> & { id: string }): AgendaWidgetItem => ({ kind: 'reminder', date: NOW.date, time: '16:00', end: null, title: 'Item', place: null, done: false, stays: (o.kind ?? 'reminder') === 'reminder', notice: null, ...o });
const snap = (o: Partial<WidgetSnapshot> = {}): WidgetSnapshot => ({ v: SNAPSHOT_VERSION, owner: 'eu', ...o });
const meal = (o: object) => ({ id: id(50), name: 'Jantar', time: '19:30', description: 'Omelete\ne salada', weekdays: 127, kcal: 500, protein_g: 30, carbs_g: 20, fat_g: 10, ...o });
const goals = { kcal: 2000, protein: 120, carbs: 240, fat: 60 };
const day = (o: Partial<WidgetPlanDay>): WidgetPlanDay => ({ date: NOW.date, planId: id(1), n: 12, total: 30, label: 'Salmos 23 a 25', unread: ['PSA.23'], done: false, progress: 0.4, gain: 0.1, href: '/x', ...o });

function memory() {
  const data = new Map<string, string>();
  const tick = () => new Promise<void>((r) => setTimeout(r, 0));
  const storage: WidgetStorage = {
    getItem: async (k) => (await tick(), data.get(k) ?? null),
    setItem: async (k, v) => (await tick(), void data.set(k, v)),
    removeItem: async (k) => (await tick(), void data.delete(k)),
  };
  return { data, storage };
}

describe('Seu dia e Próximo', () => {
  const agenda = {
    busy: [],
    items: [
      item({ id: id(9), date: '2026-12-28', time: '09:00', title: 'Atrasado' }),
      item({ id: id(1), kind: 'event', time: null, title: 'Feriado' }),
      item({ id: id(2), kind: 'event', time: '10:00', end: '11:00', title: 'Já foi' }),
      item({ id: id(3), kind: 'event', time: '13:00', end: '14:00', title: 'Em andamento' }),
      item({ id: id(4), title: 'Condomínio' }),
      item({ id: id(7), time: '15:00', title: 'Todo dia', stays: false }),
      item({ id: id(5), time: '08:00', title: 'Feito', done: true }),
      item({ id: id(6), date: '2026-12-31', time: '09:00', title: 'Amanhã' }),
    ],
  };

  it('conta o que acabou e o que foi feito; lista atrasado, dia inteiro e o resto por hora, com a refeição', () => {
    const v = dayView(snap({ agenda, diet: { plan: [meal({})], logs: [], goals } }), NOW);
    expect([v.done, v.total]).toEqual([2, 6]);
    expect(v.rows.map((r) => r.title)).toEqual(['Atrasado', 'Feriado', 'Em andamento', 'Todo dia', 'Condomínio', 'Jantar']);
    expect(v.rows[0]).toMatchObject({ time: '28/12', meta: 'Lembrete atrasado' });
    expect(v.rows[4]!.check).toEqual({ type: 'reminder', id: id(4), date: NOW.date, time: '16:00' });
    expect(v.rows[2]!.check).toBeNull();
  });

  it('retrato de ontem: hoje não herda a contagem nem os itens que passaram', () => {
    const v = dayView(snap({ agenda }), { date: '2026-12-31', time: '08:00' });
    expect(v.total).toBe(1);
    expect(v.rows.map((r) => r.title)).toEqual(['Atrasado', 'Condomínio', 'Amanhã']);
  });

  it('próximos: sem atrasado, sem o que acabou, seguindo pelos outros dias', () => {
    expect(nextItems(agenda, NOW, 9).map((i) => i.title)).toEqual(['Feriado', 'Em andamento', 'Condomínio', 'Todo dia', 'Amanhã']);
    expect(nextItems(undefined, NOW, 2)).toEqual([]);
  });

  it('o prazo continua verdade enquanto o desenho envelhece', () => {
    expect(untilText(NOW.date, '14:30', NOW)).toBe('em até 1 h');
    expect(untilText(NOW.date, '14:46', NOW)).toBe('em até 2 h');
    expect(untilText(NOW.date, '13:45', NOW)).toBe('agora');
    expect(untilText('2026-12-31', '09:00', NOW)).toBe('amanhã');
    expect(untilText('2027-01-20', null, NOW)).toBe('20/01');
  });
});

describe('Mês', () => {
  it('marca hoje e os dias com evento', () => {
    const v = monthView({ items: [], busy: ['2026-12-25'] }, NOW);
    expect([v.name, v.year, v.weeks.length]).toEqual(['Dezembro', '2026', 5]);
    expect(v.weeks.flat().filter((c) => c.today).map((c) => c.day)).toEqual([30]);
    expect(v.weeks.flat().filter((c) => c.busy).map((c) => c.day)).toEqual([25]);
  });
  it('aceita meses de 4 e de 6 semanas', () => {
    expect(monthView(undefined, { date: '2026-02-10', time: '08:00' }).weeks).toHaveLength(4);
    expect(monthView(undefined, { date: '2027-05-10', time: '08:00' }).weeks).toHaveLength(6);
  });
});

describe('Dieta', () => {
  it('"Já comi" registra e a refeição sai do dia', () => {
    const s = snap({ diet: { plan: [meal({})], logs: [], goals } });
    const v = mealView(s.diet!, NOW)!;
    expect(v).toMatchObject({ name: 'Jantar', text: 'Omelete e salada', today: true });
    const after = applyAction(applyAction(s, v.eat), v.eat);
    expect(after.diet!.logs).toHaveLength(1);
    expect(mealView(after.diet!, NOW)).toMatchObject({ today: false, day: 'Amanhã' });
    expect(dietView(after.diet!, NOW)).toMatchObject({ kcal: '500', progress: 0.25, goal: { label: 'Faltam', value: '1.500', of: 'de 2.000' } });
  });
  it('sem meta e acima da meta', () => {
    const logs = [{ id: 'a', date: NOW.date, time: '12:00', plan_id: null, kcal: 2300, protein_g: null, carbs_g: null, fat_g: null }];
    expect(dietView({ plan: [], logs, goals: { kcal: null, protein: null, carbs: null, fat: null } }, NOW).goal).toBeNull();
    expect(dietView({ plan: [], logs, goals }, NOW)).toMatchObject({ progress: 1, goal: { label: 'Passou', value: '300' } });
  });
});

describe('Bíblia', () => {
  it('versículo e plano do dia; fora da janela, nada', () => {
    const bible = { verses: [{ date: NOW.date, ref: 'Isaías 40:31', text: 'x', href: '/y' }], last: null, plan: [day({})] };
    expect(verseView(bible, NOW)?.ref).toBe('Isaías 40:31');
    expect(verseView(bible, { date: '2027-03-01', time: '08:00' })).toBeNull();
    expect(planView(bible, NOW)?.n).toBe(12);
  });
  it('marcar o dia adianta o plano uma vez só, também nos dias seguintes', () => {
    const s = snap({ bible: { verses: [], last: null, plan: [day({}), day({ date: '2026-12-31', n: 13, progress: 0.4 })] } });
    const a: WidgetAction = { type: 'plan', planId: id(1), n: 12, refs: ['PSA.23'], date: NOW.date };
    const plan = applyAction(applyAction(s, a), a).bible!.plan;
    expect(plan.map((d) => [d.done, d.progress])).toEqual([[true, 0.5], [false, 0.5]]);
  });
});

describe('Compras', () => {
  const items = (n: number, on = (_: number) => false) => Array.from({ length: n }, (_, i) => ({ id: id(i + 1), name: `Item ${i + 1}`, on: on(i) }));
  const list = (i: ReturnType<typeof items>) => ({ list: { id: id(99), name: 'Mercado', items: i } });

  it('a lista não anda debaixo do dedo; passa adiante quando tudo à vista foi marcado', () => {
    let s = snap({ shopping: list(items(8)) });
    s = applyAction(s, { type: 'item', id: id(1), on: true });
    expect(s.shopping!.list!.items[0]).toMatchObject({ id: id(1), on: true });
    for (let i = 2; i <= 6; i++) s = applyAction(s, { type: 'item', id: id(i), on: true });
    expect(shoppingView(s.shopping)!.visible.map((x) => x.on)).toEqual([false, false, true, true, true, true]);
    expect(shoppingView(s.shopping)).toMatchObject({ done: 6, total: 8, complete: false });
  });
  it('desmarcar tudo; lista vazia não é "tudo comprado"', () => {
    const s = snap({ shopping: list(items(2, () => true)) });
    expect(shoppingView(s.shopping)!.complete).toBe(true);
    expect(shoppingView(applyAction(s, { type: 'uncheck', listId: id(99) }).shopping)!.done).toBe(0);
    expect(shoppingView(list([]))!.complete).toBe(false);
  });
  it('dados novos do app mantêm a ordem que está na tela, com os novos no topo', () => {
    const next = list([...items(2), { id: id(7), name: 'Novo', on: false }]);
    expect(keepOrder(list([...items(3)].reverse()), next).list!.items.map((i) => i.id)).toEqual([id(7), id(2), id(1)]);
  });
});

describe('Investimentos, notas e fotos', () => {
  it('valor escondido até tocar no olho; −0,0% não existe', () => {
    const s = { portfolio: { totalCents: 4832075, monthPct: 0.018, line: [] } };
    expect(investmentsView(s, false)).toMatchObject({ pct: '+1,8%', value: 'R$ ••••••' });
    expect(investmentsView(s, true)!.value.replace(/\s/g, ' ')).toBe('R$ 48.320,75');
    expect(investmentsView({ portfolio: { ...s.portfolio, monthPct: -0.0001 } }, false)!.pct).toBe('+0,0%');
    expect(investmentsView({ portfolio: { ...s.portfolio, monthPct: -0.02 } }, false)!.pct).toBe('−2,0%');
  });
  it('uma foto por hora, em rodízio; álbum sem foto no aparelho não quebra', () => {
    const album = { id: 'a', name: 'Serra', count: 24, photos: [{ uri: '1', ratio: 1 }, { uri: '2', ratio: 1.5 }] };
    expect(photoView({ album }, NOW)!.photo).not.toEqual(photoView({ album }, { ...NOW, time: '14:00' })!.photo);
    expect(photoView({ album: { ...album, photos: [] } }, NOW)!.photo).toBeNull();
  });
  it('dia da edição na hora do aparelho', () => {
    expect(editedOn(new Date(2026, 11, 30, 1).toISOString(), NOW)).toBe('Hoje');
    expect(editedOn(new Date(2026, 11, 29, 23).toISOString(), NOW)).toBe('Ontem');
    expect(editedOn(new Date(2026, 10, 2).toISOString(), NOW)).toBe('02/11');
  });
});

describe('ação que volta do toque', () => {
  it('aceita só o formato certo', () => {
    expect(parseAction({ type: 'item', id: id(1), on: true })).toEqual({ type: 'item', id: id(1), on: true });
    expect(parseAction({ type: 'item', id: 'x', on: true })).toBeNull();
    expect(parseAction({ type: 'reminder', id: id(1), date: '30/12', time: '10:00' })).toBeNull();
    expect(parseAction({ type: 'plan', planId: id(1), n: 1, date: NOW.date, refs: ["x'; drop"] })).toBeNull();
    expect(parseAction(null)).toBeNull();
    expect(parseAction({ type: 'add', listId: id(1), id: id(2), name: ' Arroz ' })).toEqual({ type: 'add', listId: id(1), id: id(2), name: 'Arroz' });
    expect(parseAction({ type: 'add', listId: id(1), id: id(2), name: '  ' })).toBeNull();
    expect(parseAction({ type: 'add', listId: id(1), id: id(2), name: 'x'.repeat(121) })).toBeNull();
    expect(parseAction({ type: 'capture', id: id(1), text: '' })).toBeNull();
    expect(parseAction({ type: 'capture', id: id(1), text: 'x'.repeat(5001) })).toBeNull();
  });
});

describe('armazenamento', () => {
  let mem: ReturnType<typeof memory>;
  let n = 0;
  const make = () => createWidgetStore(mem.storage, () => `uid-${++n}`);
  const shopping = { list: { id: id(99), name: 'Mercado', items: [1, 2, 3].map((i) => ({ id: id(i), name: `${i}`, on: false })) } };
  beforeEach(() => {
    mem = memory();
  });

  it('toques seguidos: nenhum se perde e o retrato mostra todos', async () => {
    const s = make();
    await s.publish(s.epoch(), 'eu', { shopping });
    await Promise.all([1, 2, 3].map((i) => s.act({ type: 'item', id: id(i), on: true })));
    expect(shoppingView((await s.read()).snapshot!.shopping)!.done).toBe(3);
    const seen: string[] = [];
    await make().drain('eu', async (q) => (seen.push((q.action as { id: string }).id), true));
    expect(seen).toEqual([id(1), id(2), id(3)]);
    const again = vi.fn(async () => true);
    await s.drain('eu', again);
    expect(again).not.toHaveBeenCalled();
  });

  it('item escrito no widget entra no topo, uma vez só, e já dá para marcar', async () => {
    const s = make();
    await s.publish(s.epoch(), 'eu', { shopping });
    await s.act({ type: 'add', listId: id(99), id: id(7), name: 'Café' });
    await s.act({ type: 'item', id: id(7), on: true });
    // o banco já devolveu o item, mas a fila ainda não esvaziou
    await s.publish(s.epoch(), 'eu', { shopping: { list: { ...shopping.list, items: [{ id: id(7), name: 'Café', on: false }, ...shopping.list.items] } } });
    const items = (await s.read()).snapshot!.shopping!.list!.items;
    expect(items.filter((i) => i.id === id(7))).toEqual([{ id: id(7), name: 'Café', on: true }]);
    await s.act({ type: 'add', listId: id(98), id: id(8), name: 'Outra lista' });
    expect((await s.read()).snapshot!.shopping!.list!.items).toHaveLength(4);
  });

  it('captura soma na caixa de entrada', async () => {
    const s = make();
    await s.publish(s.epoch(), 'eu', { inbox: { count: 2, last: 'x' } });
    await s.act({ type: 'capture', id: id(1), text: 'Ligar\n para a oficina ' });
    expect((await s.read()).snapshot!.inbox).toEqual({ count: 3, last: 'Ligar para a oficina' });
  });

  it('opacidade é de cada widget, fica ao sair da conta e some com o widget', async () => {
    const s = make();
    await Promise.all([s.setOpacity(4, 60), s.setOpacity(5, 0)]);
    await s.clear();
    expect((await s.read()).opacity).toEqual({ 4: 60, 5: 0 });
    await s.setOpacity(4, null);
    await s.setOpacity(5, 100);
    expect((await s.read()).opacity).toEqual({});
    mem.data.set('glife.widgets.opacity', '{"1":"x","2":-3,"a":5,"3":35}');
    expect((await s.read()).opacity).toEqual({ 3: 35 });
  });

  it('dado velho do app não desfaz o toque que ainda está na fila', async () => {
    const s = make();
    await s.publish(s.epoch(), 'eu', { shopping });
    await s.act({ type: 'item', id: id(1), on: true });
    await s.publish(s.epoch(), 'eu', { shopping });
    expect(shoppingView((await s.read()).snapshot!.shopping)!.done).toBe(1);
  });

  it('fatias chegam aos poucos; outra conta começa do zero', async () => {
    const s = make();
    await s.publish(s.epoch(), 'eu', { shopping });
    await s.publish(s.epoch(), 'eu', { inbox: { count: 1, last: 'x' } });
    expect(Object.keys((await s.read()).snapshot!)).toEqual(expect.arrayContaining(['shopping', 'inbox']));
    await s.publish(s.epoch(), 'outra', { inbox: { count: 0, last: null } });
    expect((await s.read()).snapshot!.shopping).toBeUndefined();
  });

  it('ao sair, tudo some e quem estava publicando não grava de volta', async () => {
    const s = make();
    const before = s.epoch();
    await s.publish(before, 'eu', { shopping });
    await s.act({ type: 'item', id: id(1), on: true });
    await s.choose({ note: id(5) });
    const cleared = s.clear();
    expect(await s.publish(before, 'eu', { shopping })).toBe(false);
    await cleared;
    expect((await s.read()).snapshot).toBeNull();
    expect(await s.choice()).toEqual({ note: null, album: null });
    expect(await s.act({ type: 'item', id: id(1), on: true })).toBe(false);
  });

  it('falha passageira segura a fila na ordem; ação de outra conta é descartada', async () => {
    const s = make();
    await s.publish(s.epoch(), 'outra', { shopping });
    await s.act({ type: 'item', id: id(1), on: true });
    await s.publish(s.epoch(), 'eu', { shopping });
    await s.act({ type: 'item', id: id(2), on: true });
    const run = vi.fn(async () => false);
    await s.drain('eu', run);
    await s.drain('eu', run);
    expect(run).toHaveBeenCalledTimes(2);
    expect(JSON.parse(mem.data.get('glife.widgets.queue')!)).toHaveLength(1);
  });

  it('só a chave do aparelho liga o microfone', async () => {
    const s = make();
    expect(await s.isVoiceKey('')).toBe(false);
    const { voiceKey } = await s.read();
    expect(await s.isVoiceKey(voiceKey)).toBe(true);
    expect(await s.isVoiceKey('1')).toBe(false);
  });

  it('retrato estragado ou de outra versão é ignorado', () => {
    expect(parseSnapshot('{')).toBeNull();
    expect(parseSnapshot(JSON.stringify({ v: 0, owner: 'eu' }))).toBeNull();
  });
});
