// Foto da galeria: o que sincroniza entre aparelhos. O arquivo nunca passa pelo sync; a linha só guarda medidas,
// data, legenda e se ele já está na nuvem.
import { z } from 'zod';

import { baseEntitySchema, createEntity, isoDateTime, type BaseEntity } from '../core/index.ts';

export const MEDIA = {
  /** lado maior da foto e da miniatura, em pixels */
  longSide: 2000,
  thumbSide: 600,
  quality: 0.8,
  /** teto por arquivo (o mesmo do balde) */
  fileBytes: 5_000_000,
  warnBytes: 800_000_000,
  limitBytes: 950_000_000,
  totalBytes: 1_000_000_000,
  /** endereço de leitura: validade e quantas fotos por pedido */
  viewSeconds: 600,
  viewBatch: 100,
} as const;
export const CAPTION_MAX = 200;

export const mediaMimeSchema = z.enum(['image/webp', 'image/jpeg']);
export type MediaMime = z.infer<typeof mediaMimeSchema>;
export const fileBytesSchema = z.number().int().min(1).max(MEDIA.fileBytes);

const mediaFields = z.object({
  caption: z.string().trim().max(CAPTION_MAX),
  taken_at: isoDateTime,
  mime: mediaMimeSchema,
  width: z.number().int().min(1),
  height: z.number().int().min(1),
  bytes: fileBytesSchema,
  thumb_bytes: fileBytesSchema,
  /** nulo = ainda não subiu */
  uploaded_at: isoDateTime.nullable(),
});

export type MediaItem = z.infer<typeof mediaFields> & BaseEntity;
/** Linha completa, para conferir o que veio de fora (ex.: registro guardado ao lado do arquivo). */
export const mediaItemSchema: z.ZodType<MediaItem> = z.object({ ...baseEntitySchema.shape, ...mediaFields.shape });
export type MediaDraft = Pick<MediaItem, 'taken_at' | 'mime' | 'width' | 'height' | 'bytes' | 'thumb_bytes'> & { caption?: string };

/** Aparado e no limite, sem partir um emoji ao meio (o servidor recusaria a linha). */
export function clipText(text: string, max: number): string {
  return text.trim().slice(0, max).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

export function newMedia(draft: MediaDraft, userId: string, clock?: () => Date): MediaItem {
  const caption = clipText(draft.caption ?? '', CAPTION_MAX);
  return createEntity(mediaFields, { uploaded_at: null }, { ...draft, caption }, userId, clock) as MediaItem;
}

/** Cabe em `max` pelo lado maior, sem aumentar e sem zerar o lado menor. */
export function fitSize(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** EXIF ("AAAA:MM:DD HH:MM:SS", no horário local) → milissegundos; data impossível = null. */
function exifTime(exif: string | null | undefined): number | null {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(exif ?? '');
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi, s);
  return y > 0 && date.getMonth() === mo - 1 && date.getDate() === d ? date.getTime() : null;
}

/** Quando a foto foi tirada: data da câmera, data do arquivo, agora. Data futura não vale. */
export function pickTakenAt(from: { exif?: string | null; modified?: number | null; now: Date }): string {
  const now = from.now.getTime();
  const known = [exifTime(from.exif), from.modified].find((t) => !!t && t > 0 && t <= now);
  return new Date(known ?? now).toISOString();
}
