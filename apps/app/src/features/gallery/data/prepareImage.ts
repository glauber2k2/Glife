// Reduz a foto e faz a miniatura. Recodificar descarta os metadados do arquivo, inclusive a localização; por isso a data é
// lida antes, por quem escolheu a foto.
import { MEDIA, fitSize, newMedia, pickTakenAt, type MediaMime } from '@glife/domain/gallery';
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { UserFacingError } from '@/shared/lib/errorText';

import { isDiskFull, noSpace } from './imageFile';
import type { MediaPart, PreparedPhoto } from './mediaFilesCore';
import { discardSaved, hasRoom, readSaved } from './savedImage';

export interface PhotoSource {
  uri: string;
  file?: File;
  width: number;
  height: number;
  exifDate?: string | null;
  /** data do arquivo, em milissegundos */
  modified?: number | null;
}

/** Se ainda passar do teto por arquivo. */
const LOWER_QUALITY = 0.6;
const UNREADABLE = { web: 'Este navegador não abre esta foto. Envie em JPG ou PNG.', device: 'Não deu para ler uma das fotos.' };

const FORMATS = { 'image/webp': SaveFormat.WEBP, 'image/jpeg': SaveFormat.JPEG } as const;

async function render(source: string | ImageRef, size?: { width: number; height: number }): Promise<ImageRef> {
  const context = ImageManipulator.manipulate(source, typeof source === 'string' ? { maxWidth: MEDIA.longSide, maxHeight: MEDIA.longSide } : undefined);
  try {
    return await (size ? context.resize(size) : context).renderAsync();
  } finally {
    context.release();
  }
}

/** Grava no formato pedido; null = o navegador não grava esse formato (Safari não faz WebP). */
async function encode(image: ImageRef, mime: MediaMime): Promise<MediaPart | null> {
  for (const compress of [MEDIA.quality, LOWER_QUALITY]) {
    const saved = await image.saveAsync({ format: FORMATS[mime], compress }).catch((e: unknown) => {
      if (isDiskFull(e)) throw noSpace();
      return null;
    });
    if (!saved) return null;
    const { body, bytes, type, whole } = await readSaved(saved.uri);
    if (!whole) {
      await discardSaved(saved.uri);
      throw noSpace();
    }
    if (type === mime && bytes > 0 && bytes <= MEDIA.fileBytes) return { mime, bytes, body };
    await discardSaved(saved.uri);
    if (type !== mime) return null;
  }
  return null;
}

export async function prepareImage(source: PhotoSource, userId: string, now: Date): Promise<PreparedPhoto> {
  const images: ImageRef[] = [];
  const keep = async (image: Promise<ImageRef>) => {
    images.push(await image);
    return images.at(-1)!;
  };
  try {
    if (!hasRoom()) throw noSpace();
    // A medida vale depois de abrir: já girada, ao contrário da que o seletor informa.
    let full = await keep(render(source.uri));
    const size = fitSize(full.width, full.height, MEDIA.longSide);
    if (size.width !== full.width || size.height !== full.height) full = await keep(render(full, size));
    const small = await keep(render(full, fitSize(full.width, full.height, MEDIA.thumbSide)));

    for (const mime of ['image/webp', 'image/jpeg'] as const) {
      const photo = await encode(full, mime);
      if (!photo) continue;
      const drop = async () => void (typeof photo.body === 'string' && (await discardSaved(photo.body)));
      const thumb = await encode(small, mime).catch(async (e: unknown) => {
        await drop();
        throw e;
      });
      if (!thumb) {
        await drop();
        continue;
      }
      const taken_at = pickTakenAt({ exif: source.exifDate, modified: source.modified, now });
      const media = newMedia({ taken_at, mime, ...size, bytes: photo.bytes, thumb_bytes: thumb.bytes }, userId, () => now);
      return { media, photo, thumb };
    }
    throw new Error('nenhum formato serviu');
  } catch (e) {
    if (e instanceof UserFacingError) throw e;
    if (isDiskFull(e)) throw noSpace();
    throw new UserFacingError(Platform.OS === 'web' ? UNREADABLE.web : UNREADABLE.device);
  } finally {
    images.forEach((image) => image.release());
    if (source.file) URL.revokeObjectURL(source.uri);
  }
}
