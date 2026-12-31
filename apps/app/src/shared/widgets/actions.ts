// O que dá para fazer sem abrir o app. Cada ação vale sozinha: diz o item e o resultado (nunca "inverter"), então
// repetir não estraga nada. `applyAction` mostra o resultado na hora; o banco recebe depois, pela fila.
import { SHOPPING_ITEM_NAME_MAX } from '@glife/domain/finance';

import type { ShoppingSlice, WidgetSnapshot } from './snapshot';

export type WidgetAction =
  | { type: 'reminder'; id: string; date: string; time: string }
  | { type: 'meal'; id: string; date: string; time: string }
  | { type: 'plan'; planId: string; n: number; refs: string[]; date: string }
  | { type: 'add'; listId: string; id: string; name: string }
  | { type: 'capture'; id: string; text: string }
  | { type: 'item'; id: string; on: boolean }
  | { type: 'uncheck'; listId: string };

/** Maior texto que a janela de captura guarda de uma vez. */
export const CAPTURE_MAX = 5000;
const LINE_MAX = 90;
/** A captura em uma linha, como o widget mostra. */
export const captureLine = (text: string): string | null => text.replace(/\s+/g, ' ').trim().slice(0, LINE_MAX) || null;

/** Itens que cabem no widget da lista. */
export const SHOPPING_VISIBLE = 6;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const CHAPTER = /^[1-3]?[A-Z]{2,3}\.\d{1,3}$/;

/** Valida o que volta do toque ou da fila guardada. */
export function parseAction(raw: unknown): WidgetAction | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const a = raw as Record<string, unknown>;
  const is = (v: unknown, re: RegExp): v is string => typeof v === 'string' && re.test(v);
  const filled = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
  switch (a.type) {
    case 'reminder':
    case 'meal':
      return is(a.id, ID) && is(a.date, DATE) && is(a.time, TIME) ? { type: a.type, id: a.id, date: a.date, time: a.time } : null;
    case 'plan':
      return is(a.planId, ID) && is(a.date, DATE) && typeof a.n === 'number' && Array.isArray(a.refs) && a.refs.length > 0 && a.refs.every((r) => is(r, CHAPTER))
        ? { type: 'plan', planId: a.planId, n: a.n, refs: a.refs as string[], date: a.date }
        : null;
    case 'add':
      return is(a.listId, ID) && is(a.id, ID) && filled(a.name, SHOPPING_ITEM_NAME_MAX) ? { type: 'add', listId: a.listId, id: a.id, name: a.name.trim() } : null;
    case 'capture':
      return is(a.id, ID) && filled(a.text, CAPTURE_MAX) ? { type: 'capture', id: a.id, text: a.text } : null;
    case 'item':
      return is(a.id, ID) && typeof a.on === 'boolean' ? { type: 'item', id: a.id, on: a.on } : null;
    case 'uncheck':
      return is(a.listId, ID) ? { type: 'uncheck', listId: a.listId } : null;
    default:
      return null;
  }
}

type List = NonNullable<ShoppingSlice['list']>;

/** Pendentes primeiro, sem mexer na ordem dentro de cada grupo. */
export const pendingFirst = (items: List['items']): List['items'] => [...items.filter((i) => !i.on), ...items.filter((i) => i.on)];

/** Só reordena quando tudo o que está à vista já foi marcado: a lista não anda debaixo do dedo. */
export const nextPage = (items: List['items']): List['items'] =>
  items.slice(0, SHOPPING_VISIBLE).every((i) => i.on) && items.some((i) => !i.on) ? pendingFirst(items) : items;

/** O retrato como fica depois da ação. */
export function applyAction(s: WidgetSnapshot, a: WidgetAction): WidgetSnapshot {
  switch (a.type) {
    case 'reminder':
      return s.agenda
        ? { ...s, agenda: { ...s.agenda, items: s.agenda.items.map((i) => (i.kind === 'reminder' && i.id === a.id && i.date === a.date && i.time === a.time ? { ...i, done: true } : i)) } }
        : s;
    case 'meal': {
      const meal = s.diet?.plan.find((m) => m.id === a.id);
      if (!s.diet || !meal || s.diet.logs.some((l) => l.plan_id === a.id && l.date === a.date)) return s;
      const { kcal, protein_g, carbs_g, fat_g } = meal;
      return { ...s, diet: { ...s.diet, logs: [...s.diet.logs, { id: `${a.id}:${a.date}`, date: a.date, time: a.time, plan_id: a.id, kcal, protein_g, carbs_g, fat_g }] } };
    }
    case 'plan': {
      const day = s.bible?.plan.find((d) => d.planId === a.planId && d.n === a.n && !d.done);
      if (!s.bible || !day) return s;
      const plan = s.bible.plan.map((d) =>
        d.planId !== a.planId ? d : { ...d, progress: Math.min(1, d.progress + day.gain), ...(d.n === a.n ? { done: true, unread: [], gain: 0 } : {}) },
      );
      return { ...s, bible: { ...s.bible, plan } };
    }
    case 'add':
      return s.shopping?.list?.id === a.listId ? withItems(s, (items) => (items.some((i) => i.id === a.id) ? items : [{ id: a.id, name: a.name, on: false }, ...items])) : s;
    case 'capture':
      return s.inbox ? { ...s, inbox: { count: s.inbox.count + 1, last: captureLine(a.text) } } : s;
    case 'item':
      return withItems(s, (items) => nextPage(items.map((i) => (i.id === a.id ? { ...i, on: a.on } : i))));
    case 'uncheck':
      return s.shopping?.list?.id === a.listId ? withItems(s, (items) => items.map((i) => ({ ...i, on: false }))) : s;
  }
}

function withItems(s: WidgetSnapshot, change: (items: List['items']) => List['items']): WidgetSnapshot {
  const list = s.shopping?.list;
  return list ? { ...s, shopping: { list: { ...list, items: change(list.items) } } } : s;
}

/** Lista nova na ordem que já está na tela inicial; o que entrou agora vem com os pendentes, no topo. */
export function keepOrder(prev: ShoppingSlice | undefined, next: ShoppingSlice): ShoppingSlice {
  if (!next.list) return next;
  const before = prev?.list?.id === next.list.id ? prev.list.items.map((i) => i.id) : [];
  const byId = new Map(next.list.items.map((i) => [i.id, i]));
  const kept = before.flatMap((id) => byId.get(id) ?? []);
  const known = new Set(before);
  const added = pendingFirst(next.list.items.filter((i) => !known.has(i.id)));
  return { list: { ...next.list, items: nextPage([...added, ...kept]) } };
}
