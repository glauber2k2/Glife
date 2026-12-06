// Contas dos planos usadas pelas telas (puras): ritmo, data de início, data curta, cor e dias da semana.
import { addDays, weekdayOf, type IsoDate } from '@glife/domain/time';
import { PLAN_TEMPLATES, type PlanGroup } from '@glife/domain/bible';

import { planHues } from '@/shared/ui/theme/tokens';

/** Sem modelo pronto, o formulário começa pela sequência de livros e capítulos. */
export function initialPlanContent(template?: string): {
  template: 'custom' | (typeof PLAN_TEMPLATES)[number]['id'];
  sourceType: 'groups' | 'ranges';
  name: string;
  groups: PlanGroup[];
  ranges: { id: number; from: string; to: string }[];
  days: number;
} {
  const preset = PLAN_TEMPLATES.find((item) => item.id === template);
  return {
    template: preset?.id ?? 'custom',
    sourceType: preset ? 'groups' : 'ranges',
    name: preset?.name ?? 'Meu plano de leitura',
    groups: [...(preset?.groups ?? [])],
    ranges: preset ? [] : [{ id: 1, from: '', to: '' }],
    days: preset?.days ?? 30,
  };
}

/** "≈ 3 cap./dia", "1 cap./dia" ou "1 cap. a cada 3 dias". */
export function paceLabel(chapters: number, days: number): string {
  const per = chapters / Math.max(1, days);
  if (per < 1) return `1 cap. a cada ${Math.round(1 / per)} dias`;
  const half = Math.round(per * 2) / 2;
  if (per === 1) return '1 cap./dia';
  return `≈ ${String(half).replace('.', ',')} cap./dia`;
}

export type StartOption = 'today' | 'tomorrow' | 'monday';

export function startDate(option: StartOption, today: IsoDate): IsoDate {
  if (option === 'today') return today;
  if (option === 'tomorrow') return addDays(today, 1);
  const wd = weekdayOf(today);
  return addDays(today, wd === 1 ? 7 : (8 - wd) % 7 || 7);
}

const MONTHS = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
/** "26 de dez." */
export function shortDate(d: IsoDate): string {
  return `${Number(d.slice(8, 10))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
}

const MONTHS_LONG = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
/** "19 de dezembro" */
export function longDate(d: IsoDate): string {
  return `${Number(d.slice(8, 10))} de ${MONTHS_LONG[Number(d.slice(5, 7)) - 1]}`;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
/** "Hoje", "Amanhã" ou "Seg, 7/12" (próximos dias do plano). */
export function dayWhen(d: IsoDate, today: IsoDate): string {
  if (d === today) return 'Hoje';
  if (d === addDays(today, 1)) return 'Amanhã';
  return `${WEEKDAYS[weekdayOf(d)]}, ${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}`;
}

/** Primeira cor da paleta de planos que nenhum plano ativo usa; todas usadas, volta à primeira. */
export function nextHue(used: readonly number[]): number {
  return planHues.find((h) => !used.includes(h)) ?? planHues[0];
}

export const weekdaysToMask = (days: readonly number[]): number => days.reduce((m, d) => m | (1 << d), 0);
export const maskToWeekdays = (mask: number): number[] => Array.from({ length: 7 }, (_, d) => d).filter((d) => (mask & (1 << d)) !== 0);

/** Primeiro capítulo do dia ainda não lido, sem contar o que está aberto agora (null = era o último). */
export function nextUnread(dayRefs: readonly string[], read: ReadonlySet<string>, open: string): string | null {
  return dayRefs.find((r) => r !== open && !read.has(r)) ?? null;
}
