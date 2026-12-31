// Antipausa: o vigia (apps/vigia) grava um sinal a cada 6 horas; daqui sai o que o app mostra e quando ele avisa.
// Puro: os sinais e o relógio vêm de fora; os dias e horários são os do aparelho.
import { z } from 'zod';

import type { AppNotification } from '../notifications/model.ts';

/** Uma rodada do vigia. Se existe, o Supabase respondeu; `powersyncOk` diz se o PowerSync também. */
export interface Signal {
  at: Date;
  powersyncOk: boolean;
}

/** off — o vigia nunca deu sinal · waiting — ainda no prazo do primeiro sinal · active · late — mais de 48 h sem sinal */
export type ServiceState = 'off' | 'waiting' | 'active' | 'late';

export interface ServiceHealth {
  state: ServiceState;
  lastAt: Date | null;
}

export interface ServerHealth {
  /** o pior dos dois */
  overall: ServiceState;
  supabase: ServiceHealth;
  powersync: ServiceHealth;
}

const HOUR_MS = 60 * 60 * 1000;
export const LATE_AFTER_HOURS = 48;
const LATE_MS = LATE_AFTER_HOURS * HOUR_MS;

const rowSchema = z.object({ at: z.iso.datetime({ offset: true }), powersync_ok: z.boolean() });

/** Linhas de `server_signals` (ou da cópia do aparelho): ignora o que vier torto e devolve do mais novo ao mais antigo. */
export function parseSignals(raw: unknown): Signal[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((r) => {
      const row = rowSchema.safeParse(r);
      return row.success ? [{ at: new Date(row.data.at), powersyncOk: row.data.powersync_ok }] : [];
    })
    .sort((a, b) => b.at.getTime() - a.at.getTime());
}

function health(last: Date | null, first: Date | null, now: Date): ServiceHealth {
  const since = last ?? first;
  if (!since) return { state: 'off', lastAt: null };
  if (now.getTime() - since.getTime() > LATE_MS) return { state: 'late', lastAt: last };
  return { state: last ? 'active' : 'waiting', lastAt: last };
}

const WORST: readonly ServiceState[] = ['off', 'late', 'waiting', 'active'];

/** `signals` do mais novo ao mais antigo (ver `parseSignals`). */
export function serverHealth(signals: readonly Signal[], now: Date): ServerHealth {
  const first = signals.at(-1)?.at ?? null;
  const supabase = health(signals[0]?.at ?? null, first, now);
  const powersync = health(signals.find((s) => s.powersyncOk)?.at ?? null, first, now);
  return { overall: WORST.find((w) => w === supabase.state || w === powersync.state)!, supabase, powersync };
}

/** ok — os dois · partial — só o Supabase · missing — nenhum sinal · none — antes do primeiro sinal ou ainda por vir */
export type GridCell = 'ok' | 'partial' | 'missing' | 'none';

export interface GridDay {
  /** "AAAA-MM-DD" */
  key: string;
  /** "Seg" */
  label: string;
  /** madrugada, manhã, tarde e noite */
  cells: GridCell[];
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
const p2 = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** Os últimos 7 dias, hoje por último, em 4 períodos de 6 horas. */
export function signalGrid(signals: readonly Signal[], now: Date): GridDay[] {
  const first = signals.at(-1)?.at.getTime() ?? Infinity;
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i);
    const cells = [0, 6, 12, 18].map((hour): GridCell => {
      const at = (h: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), h).getTime();
      const [from, to] = [at(hour), at(hour + 6)];
      const inside = signals.filter((s) => s.at.getTime() >= from && s.at.getTime() < to);
      if (inside.length) return inside.some((s) => s.powersyncOk) ? 'ok' : 'partial';
      return to > now.getTime() || to <= first ? 'none' : 'missing';
    });
    return { key: dayKey(day), label: WEEKDAYS[day.getDay()]!, cells };
  });
}

/** "hoje às 13:00", "ontem às 07:05", "28/12 às 13:00". */
export function signalText(at: Date, now: Date): string {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const day = dayKey(at) === dayKey(now) ? 'hoje' : dayKey(at) === dayKey(yesterday) ? 'ontem' : `${p2(at.getDate())}/${p2(at.getMonth() + 1)}`;
  return `${day} às ${p2(at.getHours())}:${p2(at.getMinutes())}`;
}

/** Aviso na central quando um serviço passa de 48 h sem sinal. Um só, mesmo com os dois parados. */
export function serverNotifications(signals: readonly Signal[], now: Date): AppNotification[] {
  const { supabase, powersync } = serverHealth(signals, now);
  const both = supabase.state === 'late';
  if (!both && powersync.state !== 'late') return [];
  const since = (both ? supabase.lastAt : powersync.lastAt) ?? signals.at(-1)!.at;
  return [
    {
      id: `servers:${both ? 'all' : 'powersync'}:${since.toISOString()}`,
      module: 'servers',
      title: both ? 'Servidores sem sinal' : 'PowerSync sem sinal',
      message: 'Mais de 48 horas. Seus dados continuam no aparelho.',
      at: new Date(since.getTime() + LATE_MS),
      route: '/ajustes/servidores',
    },
  ];
}
