// Resumo da agenda para o Início (Seu dia e Próximos). Função pura: recebe o retrato e a hora local.
import { agendaBetween, lateReminders, type CalendarEvent, type Reminder } from '@glife/domain/agenda';
import type { IsoDate, LocalTime } from '@glife/domain/time';

export interface UpcomingAgendaItem {
  key: string;
  kind: 'event' | 'reminder';
  id: string;
  date: IsoDate;
  title: string;
  meta: string;
  /** "10:30", "Dia todo" ou "Atrasado" */
  time: string;
  /** ordem do dia ("" = dia inteiro, no topo; atrasado vem antes) */
  sortKey: string;
}

export interface TodayAgenda {
  events: number;
  reminders: number;
  /** lembretes feitos + compromissos que já acabaram */
  done: number;
  total: number;
  upcoming: UpcomingAgendaItem[];
}

export function todayAgenda(data: { events: readonly CalendarEvent[]; reminders: readonly Reminder[] }, now: { date: IsoDate; time: LocalTime }): TodayAgenda {
  const items = agendaBetween(data.events, data.reminders, now.date, now.date);
  const events = items.filter((i) => i.kind === 'event');
  const reminders = items.filter((i) => i.kind === 'reminder');
  const ended = (end: string | null, start: string | null) => !!start && (end ?? start) < now.time;
  const done = reminders.filter((r) => r.done).length + events.filter((e) => ended(e.end_time, e.time)).length;
  const late: UpcomingAgendaItem[] = lateReminders(data.reminders, now)
    .filter(({ r, done: d }) => !d && r.start_date !== now.date)
    .map(({ r }) => ({ key: `late:${r.id}`, kind: 'reminder', id: r.id, date: r.start_date, title: r.title, meta: 'Lembrete atrasado', time: 'Atrasado', sortKey: '!' }));
  const next: UpcomingAgendaItem[] = items
    .filter((i) => (i.kind === 'reminder' ? !i.done : !ended(i.end_time, i.time)))
    .map((i) => ({
      key: `${i.kind}:${i.id}:${i.date}:${i.time ?? ''}`,
      kind: i.kind,
      id: i.id,
      date: i.date,
      title: i.title,
      meta: i.kind === 'event' ? (i.location ? `Agenda · ${i.location}` : 'Agenda') : 'Lembrete',
      time: i.time ?? 'Dia todo',
      sortKey: i.time ?? '',
    }));
  const upcoming = [...late, ...next].sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));
  return { events: events.length, reminders: reminders.length, done, total: items.length, upcoming };
}
