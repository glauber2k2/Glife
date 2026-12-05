// Eventos da agenda como itens buscáveis ("Ligar a…" no leitor) e como fonte de vínculos/tags.
import { CalendarCheck } from 'lucide-react-native';
import { useMemo } from 'react';

import type { EventLinkerPort, TaggedItemUiSource } from '@/features/links';

import { useAgendaMaybe } from './AgendaData';

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
const formatMeta = (date: string, time: string | null) => {
  const parts = date.split('-');
  const d = parts.length === 3 ? `${parts[2]}/${parts[1]}` : date;
  return time ? `Evento · ${d}, ${time.slice(0, 5)}` : `Evento · ${d}`;
};

export function useAgendaLinkerPort(): EventLinkerPort | null {
  const agenda = useAgendaMaybe();
  const events = agenda?.data?.events ?? null;
  return useMemo(() => {
    if (!agenda) return null;
    return {
      async search(query: string) {
        const q = fold(query);
        const list = events ?? [];
        const filtered = q ? list.filter((e) => fold(e.title).includes(q) || fold(e.location ?? '').includes(q)) : list;
        return filtered.slice(0, 20).map((e) => ({
          id: e.id,
          title: e.title,
          meta: formatMeta(e.start_date, e.start_time),
        }));
      },
    };
  }, [agenda, events]);
}

export function useAgendaTaggedSource(): TaggedItemUiSource | null {
  const repo = useAgendaMaybe()?.repo ?? null;
  return useMemo(() => {
    if (!repo) return null;
    const live = async (ids: readonly string[]) => (await Promise.all(ids.map((id) => repo.getEvent(id).catch(() => null)))).filter((e) => e !== null);
    return {
      type: 'event',
      label: 'Eventos',
      icon: CalendarCheck,
      module: 'agenda',
      async alive(ids) {
        return (await live(ids)).map((e) => e.id);
      },
      async resolve(ids) {
        return (await live(ids)).map((e) => ({
          id: e.id,
          title: e.title,
          meta: formatMeta(e.start_date, e.start_time),
          href: `/agenda/evento/${e.id}`,
        }));
      },
    };
  }, [repo]);
}
