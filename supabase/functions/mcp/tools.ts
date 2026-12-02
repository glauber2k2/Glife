// Executores das ferramentas da agenda no MCP: mesmas regras do app (repositório do domínio), com UUIDs e texto real.
// A entrada já chega validada pelo Zod da definição (handler). Erros do repositório sobem como RepositoryError.
import { agendaBetween, type AgendaRepository, type CalendarEvent, type EventPatch, type Reminder, type ReminderPatch } from '@glife/domain/agenda';

export type McpExecutor = (input: unknown) => Promise<unknown>;

/** Linha para o modelo: sem `user_id` (não serve para nada lá). */
const publicRow = ({ user_id: _owner, ...rest }: CalendarEvent | Reminder) => rest;
const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

export function createMcpTools(agenda: AgendaRepository): Record<string, McpExecutor> {
  return {
    async agenda_list(input) {
      const { from, to } = input as { from: string; to: string };
      const snap = await agenda.snapshot();
      const items = agendaBetween(snap.events, snap.reminders, from, to).map((i) => ({
        kind: i.kind,
        id: i.id,
        title: i.title,
        date: i.date,
        time: i.time,
        end_time: i.end_time,
        location: i.location,
        repeats: i.repeats,
        done: i.done,
      }));
      return { items };
    },
    async event_get(input) {
      return publicRow(await agenda.getEvent((input as { event: string }).event));
    },
    async event_create(input) {
      const i = input as CalendarEvent;
      return publicRow(await agenda.createEvent({ ...i, end_date: i.end_date ?? i.start_date }));
    },
    async event_update(input) {
      const { event, ...patch } = input as { event: string } & EventPatch;
      return publicRow(await agenda.updateEvent(event, defined(patch) as EventPatch));
    },
    async event_trash(input) {
      await agenda.removeEvent((input as { event: string }).event);
      return { ok: true };
    },
    async reminder_get(input) {
      return publicRow(await agenda.getReminder((input as { reminder: string }).reminder));
    },
    async reminder_create(input) {
      return publicRow(await agenda.createReminder(input as Reminder));
    },
    async reminder_update(input) {
      const { reminder, ...patch } = input as { reminder: string } & ReminderPatch;
      return publicRow(await agenda.updateReminder(reminder, defined(patch) as ReminderPatch));
    },
    async reminder_complete(input) {
      const { reminder, date, time } = input as { reminder: string; date: string; time?: string };
      return publicRow(await agenda.completeReminder(reminder, date, time));
    },
    async reminder_uncomplete(input) {
      const { reminder, date, time } = input as { reminder: string; date: string; time?: string };
      return publicRow(await agenda.uncompleteReminder(reminder, date, time));
    },
    async reminder_trash(input) {
      await agenda.removeReminder((input as { reminder: string }).reminder);
      return { ok: true };
    },
  };
}
