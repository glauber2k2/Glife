import { useMemo } from 'react';

import { matchByTitle, type TargetSource } from '@/features/links';

import { useAgendaMaybe } from './AgendaData';

/** Eventos e lembretes como alvo de vínculos e avisos; vazio sem sessão. */
export function useAgendaTargetSources(): TargetSource[] {
  const repo = useAgendaMaybe()?.repo ?? null;
  return useMemo(() => {
    if (!repo) return [];
    return [
      {
        type: 'event',
        table: 'events',
        noun: 'Este evento',
        routePrefix: '/agenda/evento/',
        href: async (id) => `/agenda/evento/${id}`,
        restore: (id) => repo.restoreEvent(id),
        kindLabel: 'Evento',
        title: async (id) => (await repo.getEvent(id).catch(() => null))?.title ?? null,
        search: async (query, limit) => matchByTitle((await repo.snapshot()).events, query, (e) => e.title, limit),
      },
      {
        type: 'reminder',
        table: 'reminders',
        noun: 'Este lembrete',
        routePrefix: '/agenda/lembrete/',
        href: async (id) => `/agenda/lembrete/${id}`,
        restore: (id) => repo.restoreReminder(id),
        kindLabel: 'Lembrete',
        title: async (id) => (await repo.getReminder(id).catch(() => null))?.title ?? null,
        search: async (query, limit) => matchByTitle((await repo.snapshot()).reminders, query, (r) => r.title, limit),
      },
    ];
  }, [repo]);
}
