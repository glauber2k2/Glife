// Enviar e baixar no Android. Os arquivos guardados têm nome de id: copia com o nome legível antes de entregar.
import { Directory, File, Paths } from 'expo-file-system';

import { canSaveToPictures, saveToPictures, shareImages } from '../../../../modules/photo-export';
import type { ExportFile } from './exportPhotos';
import type { Shared } from './savePhoto';

/** Antes do Android 10, gravar em Imagens exige permissão: "Baixar" abre o compartilhar. */
export const savesToDevice = canSaveToPictures;

export async function saveFiles(files: ExportFile[]): Promise<Shared> {
  if (!savesToDevice) return shareFiles(files);
  for (const f of files) await saveToPictures(f.uri, f.name, f.mime);
  return 'saved';
}

export async function shareFiles(files: ExportFile[]): Promise<Shared> {
  // Só limpa no envio seguinte: o outro aplicativo ainda está lendo depois que esta função termina.
  const folder = new Directory(Paths.cache, 'enviar');
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  const uris: string[] = [];
  for (const f of files) {
    const copy = new File(folder, f.name);
    await new File(f.uri).copy(copy);
    uris.push(copy.contentUri);
  }
  const mimes = new Set(files.map((f) => f.mime));
  await shareImages(uris, mimes.size === 1 ? files[0]!.mime : 'image/*');
  return 'shared';
}
