import { addDays, type IsoDate } from '@glife/domain/time';

/** Segunda-feira da semana de `iso` (a faixa de dias da Agenda vai de segunda a domingo). */
export function weekStart(iso: IsoDate): IsoDate {
  const wd = new Date(`${iso}T12:00:00Z`).getUTCDay();
  return addDays(iso, wd === 0 ? -6 : 1 - wd);
}

export interface WeekEvent {
  id: string;
  date: IsoDate;
  /** HH:MM */
  time: string | null;
  end_time: string | null;
  end_date: IsoDate;
}

export interface WeekBlock<E extends WeekEvent> {
  event: E;
  /** horas desde o começo da grade */
  top: number;
  /** duração em horas (mínimo 0,5) */
  height: number;
  /** faixa ocupada quando há eventos ao mesmo tempo */
  lane: number;
  lanes: number;
}

const hours = (time: string) => Number(time.slice(0, 2)) + Number(time.slice(3, 5)) / 60;
const FIRST = 7;
const LAST = 22;

/** Horas mostradas na grade: das 7 às 22, ou mais cedo e mais tarde quando a semana pede. */
export function weekHours(events: readonly WeekEvent[]): { from: number; to: number } {
  let from = FIRST;
  let to = LAST;
  for (const e of events) {
    if (!e.time) continue;
    from = Math.min(from, Math.floor(hours(e.time)));
    to = Math.max(to, Math.ceil(endOf(e)));
  }
  return { from, to: Math.min(24, to) };
}

function endOf(e: WeekEvent): number {
  const start = hours(e.time!);
  // Termina em outro dia: o bloco vai até o fim da grade deste dia.
  if (e.end_date !== e.date) return 24;
  const end = e.end_time ? hours(e.end_time) : start + 1;
  return Math.min(24, Math.max(end, start + 0.5));
}

/** Blocos de um dia: posição, altura e faixas lado a lado para os que se sobrepõem. */
export function dayBlocks<E extends WeekEvent>(events: readonly E[], from: number): WeekBlock<E>[] {
  const timed = events.filter((e) => e.time).sort((a, b) => hours(a.time!) - hours(b.time!) || endOf(b) - endOf(a));
  const out: WeekBlock<E>[] = [];
  let group: WeekBlock<E>[] = [];
  let ends: number[] = [];
  const close = () => {
    for (const b of group) b.lanes = ends.length;
    group = [];
    ends = [];
  };
  for (const event of timed) {
    const start = hours(event.time!);
    const end = endOf(event);
    if (ends.length > 0 && ends.every((e) => e <= start)) close();
    let lane = ends.findIndex((e) => e <= start);
    if (lane < 0) lane = ends.length;
    ends[lane] = end;
    const block = { event, top: start - from, height: end - start, lane, lanes: 1 };
    group.push(block);
    out.push(block);
  }
  close();
  return out;
}
