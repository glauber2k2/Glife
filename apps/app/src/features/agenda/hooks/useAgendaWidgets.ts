import { localNow } from '@glife/domain/time';
import { useMemo } from 'react';

import type { AgendaSlice } from '@/shared/widgets';

import { agendaSlice } from '../components/agendaWidgets';
import { useAgendaMaybe } from './AgendaData';

/** null antes da primeira leitura. */
export function useAgendaWidgets(): AgendaSlice | null {
  const data = useAgendaMaybe()?.data ?? null;
  const { date } = localNow();
  // Só o dia importa: a hora é conferida quando o widget desenha.
  return useMemo(() => (data ? agendaSlice(data, { date, time: '00:00' }) : null), [data, date]);
}
