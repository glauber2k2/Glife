// Do retrato e da hora para o que cada widget diz. Puro: a mesma conta vale com o app aberto ou fechado, e um retrato de
// dias atrás mostra só o que ainda vale.
import { monthGrid } from '@glife/domain/agenda';
import { dayTotals, nextMeal, type MealLog, type MealPlanItem } from '@glife/domain/diet';
import { formatBRL } from '@glife/domain/finance';
import { addDays, daysBetween, minutesOf, weekdayOf, type IsoDate, type LocalTime } from '@glife/domain/time';

import { SHOPPING_VISIBLE, type WidgetAction } from './actions';
import type { AgendaSlice, AgendaWidgetItem, AlbumSlice, BibleSlice, DietSlice, InvestmentsSlice, ShoppingSlice, WidgetSnapshot } from './snapshot';

export interface Now {
  date: IsoDate;
  time: LocalTime;
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const dayOf = (d: IsoDate) => Number(d.slice(8, 10));

/** "Quarta, 30 de dezembro" */
export const longDay = (d: IsoDate) => `${WEEKDAYS[weekdayOf(d)]}, ${dayOf(d)} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
/** "Quarta, 30" */
export const shortDay = (d: IsoDate) => `${WEEKDAYS[weekdayOf(d)]}, ${dayOf(d)}`;
/** "Hoje", "Amanhã", "Sexta" (até 6 dias) ou "12/01" */
export function dayName(d: IsoDate, today: IsoDate): string {
  const n = daysBetween(today, d);
  if (n === 0) return 'Hoje';
  if (n === 1) return 'Amanhã';
  if (n === -1) return 'Ontem';
  return n > 1 && n < 7 ? WEEKDAYS[weekdayOf(d)]! : `${d.slice(8, 10)}/${d.slice(5, 7)}`;
}

/** O Android só redesenha a cada 30 min: "em até" continua verdade enquanto o desenho envelhece. */
export function untilText(date: IsoDate, time: LocalTime | null, now: Now): string {
  if (date !== now.date) return dayName(date, now.date).toLowerCase();
  if (time === null) return 'hoje';
  const min = minutesOf(time) - minutesOf(now.time);
  if (min <= 0) return 'agora';
  return `em até ${Math.ceil(min / 60)} h`;
}

// ---------- Agenda ----------

const ended = (i: AgendaWidgetItem, now: Now) => i.kind === 'event' && i.time !== null && (i.end ?? i.time) < now.time;
const byTime = (a: { sort: string }, b: { sort: string }) => (a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0);
const itemHref = (i: AgendaWidgetItem) => `/agenda/${i.kind === 'event' ? 'evento' : 'lembrete'}/${i.id}?data=${i.date}`;
const doneAction = (i: AgendaWidgetItem): WidgetAction | null => (i.kind === 'reminder' && i.time ? { type: 'reminder', id: i.id, date: i.date, time: i.time } : null);

export interface DayRow {
  key: string;
  icon: 'calendar-check' | 'alarm-clock' | 'salad';
  hue: 'agenda' | 'reminders' | 'diet';
  title: string;
  meta: string;
  time: string;
  href: string;
  check: WidgetAction | null;
  sort: string;
}

export interface DayView {
  done: number;
  total: number;
  rows: DayRow[];
}

/** O que ainda vem hoje: atrasados, dia inteiro, depois por hora; a próxima refeição entra na fila. */
export function dayView(s: WidgetSnapshot, now: Now): DayView {
  const items = s.agenda?.items ?? [];
  const today = items.filter((i) => i.date === now.date);
  const late = items.filter((i) => i.date < now.date && i.stays && !i.done);
  const rows: DayRow[] = [...late, ...today.filter((i) => !i.done && !ended(i, now))].map((i) => ({
    key: `${i.id}:${i.date}:${i.time ?? ''}`,
    icon: i.kind === 'event' ? 'calendar-check' : 'alarm-clock',
    hue: i.kind === 'event' ? 'agenda' : 'reminders',
    title: i.title,
    meta: i.kind === 'event' ? (i.place ? `Agenda · ${i.place}` : 'Agenda') : i.date < now.date ? 'Lembrete atrasado' : 'Lembrete',
    time: i.date < now.date ? dayName(i.date, now.date) : (i.time ?? 'Dia todo'),
    href: itemHref(i),
    check: doneAction(i),
    sort: i.date < now.date ? `!${i.date}` : (i.time ?? '#'),
  }));
  const meal = s.diet && mealView(s.diet, now);
  if (meal?.today) rows.push({ key: `meal:${meal.id}`, icon: 'salad', hue: 'diet', title: meal.name, meta: meal.text ? `Dieta · ${meal.text}` : 'Dieta', time: meal.time, href: '/dieta', check: meal.eat, sort: meal.time });
  return { done: today.filter((i) => i.done || ended(i, now)).length, total: today.length, rows: rows.sort(byTime) };
}

export interface NextItem {
  icon: 'calendar-check' | 'alarm-clock';
  title: string;
  /** "14:30" ou "Dia todo" */
  time: string;
  until: string;
  place: string | null;
  href: string;
  date: IsoDate;
  /** lembrete se conclui no próprio widget */
  check: WidgetAction | null;
}

/** Os próximos compromissos e lembretes, de hoje em diante (atrasado não é próximo). */
export function nextItems(a: AgendaSlice | undefined, now: Now, max: number): NextItem[] {
  return (a?.items ?? [])
    .filter((i) => !i.done && (i.date > now.date || (i.date === now.date && !ended(i, now) && (i.kind === 'event' || (i.time ?? '') >= now.time))))
    .slice(0, max)
    .map((i) => ({
      icon: i.kind === 'event' ? 'calendar-check' : 'alarm-clock',
      title: i.title,
      time: i.time ?? 'Dia todo',
      until: untilText(i.date, i.time, now),
      place: i.place,
      href: itemHref(i),
      date: i.date,
      check: doneAction(i),
    }));
}

/** "16:00 · Condomínio"; noutro dia, "Amanhã · Condomínio". */
export const shortItem = (i: NextItem, now: Now) => `${i.date === now.date ? i.time : dayName(i.date, now.date)} · ${i.title}`;

export interface MonthView {
  name: string;
  year: string;
  weeks: { day: number; date: IsoDate; inMonth: boolean; today: boolean; busy: boolean }[][];
}

export function monthView(a: AgendaSlice | undefined, now: Now): MonthView {
  const busy = new Set(a?.busy ?? []);
  const cells = monthGrid(now.date.slice(0, 7)).map((c) => ({ day: dayOf(c.date), date: c.date, inMonth: c.inMonth, today: c.date === now.date, busy: busy.has(c.date) }));
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  return { name: capital(MONTHS[Number(now.date.slice(5, 7)) - 1]!), year: now.date.slice(0, 4), weeks };
}

// ---------- Dieta ----------

const plans = (d: DietSlice) => d.plan.map((m) => ({ ...m, deleted_at: null }) as unknown as MealPlanItem);
const logs = (d: DietSlice) => d.logs.map((l) => ({ ...l, deleted_at: null }) as unknown as MealLog);

export interface MealView {
  id: string;
  name: string;
  time: string;
  text: string;
  today: boolean;
  day: string;
  eat: WidgetAction;
}

export function mealView(d: DietSlice, now: Now): MealView | null {
  const next = nextMeal(plans(d), logs(d), now);
  if (!next) return null;
  const { id, name, time, description } = next.item;
  return {
    id,
    name,
    time,
    text: description.replace(/\s+/g, ' ').trim(),
    today: next.date === now.date,
    day: dayName(next.date, now.date),
    eat: { type: 'meal', id, date: now.date, time: now.time },
  };
}

const int = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ratio = (v: number, goal: number | null) => (goal ? Math.min(1, v / goal) : 0);

export interface DietView {
  kcal: string;
  progress: number;
  /** null = sem meta de calorias */
  goal: { label: 'Faltam' | 'Passou'; value: string; of: string } | null;
  macros: { name: string; value: string; progress: number; hue: 'agenda' | 'shopping' | 'inbox' }[];
}

export function dietView(d: DietSlice, now: Now): DietView {
  const t = dayTotals(logs(d).filter((l) => l.date === now.date));
  const g = d.goals;
  const left = (g.kcal ?? 0) - t.kcal;
  return {
    kcal: int(t.kcal),
    progress: ratio(t.kcal, g.kcal),
    goal: g.kcal ? { label: left >= 0 ? 'Faltam' : 'Passou', value: int(Math.abs(left)), of: `de ${int(g.kcal)}` } : null,
    macros: [
      { name: 'Prot.', value: `${int(t.protein_g)} g`, progress: ratio(t.protein_g, g.protein), hue: 'agenda' },
      { name: 'Carb.', value: `${int(t.carbs_g)} g`, progress: ratio(t.carbs_g, g.carbs), hue: 'shopping' },
      { name: 'Gord.', value: `${int(t.fat_g)} g`, progress: ratio(t.fat_g, g.fat), hue: 'inbox' },
    ],
  };
}

// ---------- Bíblia, compras, investimentos, notas e fotos ----------

export const verseView = (b: BibleSlice | undefined, now: Now) => b?.verses.find((v) => v.date === now.date) ?? null;
export const planView = (b: BibleSlice | undefined, now: Now) => b?.plan.find((d) => d.date === now.date) ?? null;

export interface ShoppingView {
  id: string;
  name: string;
  total: number;
  done: number;
  visible: { id: string; name: string; on: boolean }[];
  complete: boolean;
}

export function shoppingView(s: ShoppingSlice | undefined): ShoppingView | null {
  const list = s?.list;
  if (!list) return null;
  const done = list.items.filter((i) => i.on).length;
  return { id: list.id, name: list.name, total: list.items.length, done, visible: list.items.slice(0, SHOPPING_VISIBLE), complete: done > 0 && done === list.items.length };
}

export function investmentsView(s: InvestmentsSlice | undefined, money: boolean): { pct: string; value: string; line: number[] } | null {
  const p = s?.portfolio;
  if (!p) return null;
  const pct = Math.round(Math.abs(p.monthPct) * 1000) / 10;
  return { pct: `${p.monthPct < 0 && pct > 0 ? '−' : '+'}${pct.toFixed(1).replace('.', ',')}%`, value: money ? formatBRL(p.totalCents) : 'R$ ••••••', line: p.line };
}

/** Uma foto por hora, em rodízio. */
export function photoView(s: AlbumSlice | undefined, now: Now): { id: string; name: string; count: number; photo: { uri: string; ratio: number } | null } | null {
  const a = s?.album;
  if (!a) return null;
  const hour = daysBetween('2026-01-01', now.date) * 24 + Number(now.time.slice(0, 2));
  const n = a.photos.length;
  return { id: a.id, name: a.name, count: a.count, photo: n ? a.photos[((hour % n) + n) % n]! : null };
}

/** "Hoje", "Ontem" ou "12/01", do instante gravado. */
export function editedOn(iso: string, now: Now): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return local > now.date ? 'Hoje' : local < addDays(now.date, -1) ? `${local.slice(8, 10)}/${local.slice(5, 7)}` : dayName(local, now.date);
}
