// Textos e contas das telas da galeria. Funções puras.
import { albumViews, findPhotos, type GallerySnapshot, type MediaItem } from '@glife/domain/gallery';
import { localNow } from '@glife/domain/time';

import { longDay, shortDay } from '@/shared/lib/calendarInput';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export const countText = (n: number): string => (n === 0 ? 'Nenhuma foto' : n === 1 ? '1 foto' : `${number.format(n)} fotos`);
export const albumCountText = (n: number): string => (n === 0 ? 'Nenhum álbum' : n === 1 ? '1 álbum' : `${number.format(n)} álbuns`);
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

/** Título e apoio da foto: a legenda, ou o dia quando não há. */
export function photoHeading(media: MediaItem, now?: Date): { title: string; subtitle: string } {
  const { short, time } = photoDate(media.taken_at, now);
  return media.caption ? { title: media.caption, subtitle: `${short} · ${time}` } : { title: short, subtitle: time };
}

/** "22/12 a 24/12"; com o ano se alguma foto não for deste. */
export function periodText(photos: MediaItem[], now: Date = new Date()): string {
  const days = photos.map((m) => localNow(new Date(m.taken_at)).date).sort();
  if (!days.length) return '';
  const withYear = days.some((d) => d.slice(0, 4) !== String(now.getFullYear()));
  const text = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}${withYear ? `/${d.slice(0, 4)}` : ''}`;
  const [first, last] = [text(days[0]!), text(days.at(-1)!)];
  return first === last ? first : `${first} a ${last}`;
}

/** Pergunta antes de apagar de vez. */
export function trashText(photos: MediaItem[]): string {
  const { length } = photos;
  const waiting = photos.filter((m) => m.uploaded_at === null).length;
  const text = `${length === 1 ? '1 foto será apagada' : `${number.format(length)} fotos serão apagadas`} de vez, neste e nos outros aparelhos. Não dá para desfazer.`;
  if (!waiting) return text;
  if (length === 1) return `${text} Ela ainda não subiu.`;
  return `${text} ${waiting === 1 ? '1 delas ainda não subiu' : `${number.format(waiting)} delas ainda não subiram`}.`;
}

/** De onde a foto foi aberta: as vizinhas são as dessa lista. */
export interface PhotoOrigin {
  album?: string;
  busca?: string;
}

/** Se a foto aberta não está na lista de origem (saiu do álbum, mudou a legenda), valem todas as da galeria. */
export function photoList({ media, albums, albumItems }: GallerySnapshot, open: string, { album, busca }: PhotoOrigin): MediaItem[] {
  if (!album && !busca) return media;
  const views = albumViews(albums, albumItems, media);
  const list = album ? views.find((a) => a.id === album)?.photos : findPhotos(media, views, busca!).photos;
  return list?.some((m) => m.id === open) ? list : media;
}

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
