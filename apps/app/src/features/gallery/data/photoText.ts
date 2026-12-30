// Textos e contas das telas da galeria. Funções puras.
import { localNow } from '@glife/domain/time';

import { longDay, shortDay } from '@/shared/lib/calendarInput';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const countText = (n: number): string => (n === 0 ? 'Nenhuma foto' : n === 1 ? '1 foto' : `${number.format(n)} fotos`);
export const addedText = (n: number): string => (n === 1 ? 'Foto adicionada' : `${number.format(n)} fotos adicionadas`);

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Dia (por extenso e curto) e hora em que a foto foi tirada, no fuso do aparelho. */
export function photoDate(iso: string, now: Date = new Date()): { day: string; short: string; time: string } {
  const { date, time } = localNow(new Date(iso));
  const year = date.slice(0, 4);
  const short = capital(shortDay(date)).replace(/ (?=[a-z]+$)/, ' de ');
  // Com o ano, o dia da semana sai: o título precisa caber no celular estreito.
  if (year !== String(now.getFullYear())) return { day: `${capital(longDay(date))} de ${year}`, short: `${short.replace(/^.+, /, '')} de ${year}`, time };
  return { day: capital(longDay(date)), short, time };
}

export const sizeText = (bytes: number): string =>
  bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${number.format(bytes / 1_000_000)} MB`;

/** Foto anterior (-1) ou próxima (1) na ordem da tela. */
export function neighbor(ids: readonly string[], id: string, step: -1 | 1): string | null {
  const at = ids.indexOf(id);
  return at < 0 ? null : (ids[at + step] ?? null);
}

/** Até `size` fotos em volta da aberta. */
export function nearby(ids: readonly string[], id: string, size: number): string[] {
  const at = Math.max(0, ids.indexOf(id));
  const start = Math.max(0, Math.min(at - Math.floor(size / 2), ids.length - size));
  return ids.slice(start, start + size);
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Onde a foto inteira fica dentro da área, centrada. */
export function stageBox(area: { width: number; height: number }, ratio: number): Box {
  const w = Math.min(area.width, area.height * ratio);
  const h = w / ratio;
  return { x: (area.width - w) / 2, y: (area.height - h) / 2, w, h };
}

/** Deslocamento e escala que põem a foto aberta exatamente sobre a miniatura. */
export const flightFrom = (from: Box, to: Box) => ({
  dx: from.x + from.w / 2 - (to.x + to.w / 2),
  dy: from.y + from.h / 2 - (to.y + to.h / 2),
  sx: from.w / to.w,
  sy: from.h / to.h,
});
