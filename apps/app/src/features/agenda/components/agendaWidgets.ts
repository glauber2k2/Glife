// A fatia da agenda nos widgets: atrasados, os próximos dias e os dias com evento (para o calendário). Pura.
import { agendaBetween, isMultiTime, lateReminders, reminderNoticeKey, type AgendaItem, type AgendaSnapshot } from '@glife/domain/agenda';
import { addDays, type IsoDate, type LocalTime } from '@glife/domain/time';

import type { AgendaSlice, AgendaWidgetItem } from '@/shared/widgets';

/** Dias à frente: o widget continua certo com o app fechado por duas semanas. */
const DAYS = 14;
const MAX_ITEMS = 120;
const MONTH_AHEAD = 62;

export function agendaSlice(data: AgendaSnapshot, now: { date: IsoDate; time: LocalTime }): AgendaSlice {
  const reminders = new Map(data.reminders.map((r) => [r.id, r]));
  const toItem = (i: Pick<AgendaItem, 'kind' | 'id' | 'date' | 'time' | 'end_time' | 'title' | 'location' | 'done'>): AgendaWidgetItem => {
    const r = i.kind === 'reminder' ? reminders.get(i.id) : undefined;
    return {
      kind: i.kind,
      id: i.id,
      date: i.date,
      time: i.time,
      end: i.end_time,
      title: i.title,
      place: i.location || null,
      done: i.done,
      stays: !!r && r.frequency === 'none' && !isMultiTime(r),
      notice: r && i.time ? reminderNoticeKey(r, i.date, i.time) : null,
    };
  };
  const late = lateReminders(data.reminders, now)
    .filter(({ r, done }) => !done && r.start_date < now.date)
    .map(({ r }) => toItem({ kind: 'reminder', id: r.id, date: r.start_date, time: r.time, end_time: null, title: r.title, location: null, done: false }));
  const next = agendaBetween(data.events, data.reminders, now.date, addDays(now.date, DAYS)).map(toItem);
  const at = (i: AgendaWidgetItem) => `${i.date}T${i.time ?? ''}`;
  next.sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0));
  const month = `${now.date.slice(0, 7)}-01`;
  const busy = [...new Set(agendaBetween(data.events, [], month, addDays(month, MONTH_AHEAD)).map((e) => e.date))].sort();
  return { items: [...late, ...next].slice(0, MAX_ITEMS), busy };
}
