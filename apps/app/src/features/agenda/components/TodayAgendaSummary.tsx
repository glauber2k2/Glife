// Entrega o resumo da agenda de hoje para o Início (Seu dia e Próximos), lido do banco local.
import { localNow } from '@glife/domain/time';
import type { ReactNode } from 'react';

import { useAgendaMaybe } from '../hooks/AgendaData';
import { todayAgenda, type TodayAgenda } from './todaySummary';

/** null enquanto a primeira leitura não termina ou sem sessão. */
export function TodayAgendaSummary({ children }: { children: (summary: TodayAgenda | null) => ReactNode }) {
  const agenda = useAgendaMaybe();
  return <>{children(agenda?.data ? todayAgenda(agenda.data, localNow()) : null)}</>;
}
