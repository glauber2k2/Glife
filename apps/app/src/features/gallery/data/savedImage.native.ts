// Resultado da redução no Android: um arquivo temporário, que `mediaFiles` move para a pasta das pendentes.
import { File } from 'expo-file-system';

export async function readSaved(uri: string): Promise<{ body: Blob | string; bytes: number; type: string }> {
  return { body: uri, bytes: new File(uri).size, type: uri.toLowerCase().endsWith('.webp') ? 'image/webp' : 'image/jpeg' };
}
/** Versão que não vai ser usada (grande demais). */
export async function discardSaved(uri: string): Promise<void> {
  const file = new File(uri);
  if (file.exists) file.delete();
}
