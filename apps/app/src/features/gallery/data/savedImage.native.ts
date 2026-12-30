// Resultado da redução no Android: um arquivo temporário, que `mediaFiles` move para a pasta das pendentes.
import { File, Paths } from 'expo-file-system';

import { isWhole } from './imageFile';
import type { SavedImage } from './savedImage';

/** Folga para a foto, a miniatura e a cópia que o seletor traz. */
const ROOM_BYTES = 30_000_000;
export const hasRoom = (): boolean => Paths.availableDiskSpace > ROOM_BYTES;

export async function readSaved(uri: string): Promise<SavedImage> {
  const file = new File(uri);
  const type = uri.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  return { body: uri, bytes: file.size, type, whole: isWhole(await file.bytes(), type) };
}
/** Versão que não vai ser usada (grande demais). */
export async function discardSaved(uri: string): Promise<void> {
  const file = new File(uri);
  if (file.exists) file.delete();
}
