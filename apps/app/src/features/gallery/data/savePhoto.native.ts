// Enviar e baixar no Android. Os arquivos guardados têm nome de id: copia com o nome legível antes de entregar.
import { File } from 'expo-file-system';

import { canSaveToPictures, discardPictures, saveToPictures, shareImages } from '../../../../modules/photo-export';
import type { ExportFile } from './exportPhotos';
import { sharedCopies } from './sharedCopies.native';
import type { ShareOptions, Shared } from './savePhoto';

/** Antes do Android 10, gravar em Imagens exige permissão: "Baixar" abre o compartilhar. */
export const savesToDevice = canSaveToPictures;

/** Todas ou nenhuma: se uma falhar ou o usuário cancelar, as que já entraram em Imagens saem. */
export async function saveFiles(files: ExportFile[], signal?: AbortSignal): Promise<Shared> {
  if (!savesToDevice) return shareFiles(files, { signal });
  const saved: string[] = [];
  try {
    for (const f of files) {
      if (signal?.aborted) break;
      saved.push(await saveToPictures(f.uri, f.name, f.mime));
    }
  } catch (e) {
    await discardPictures(saved);
    throw e;
  }
  if (!signal?.aborted) return 'saved';
  await discardPictures(saved);
  return 'cancelled';
}

export async function shareFiles(files: ExportFile[], { signal }: ShareOptions = {}): Promise<Shared> {
  // Só limpa no envio seguinte: o outro aplicativo ainda está lendo depois que esta função termina.
  sharedCopies.clear();
  const folder = sharedCopies.folder();
  folder.create({ intermediates: true });
  const uris: string[] = [];
  for (const f of files) {
    if (signal?.aborted) break;
    const copy = new File(folder, f.name);
    await new File(f.uri).copy(copy);
    uris.push(copy.contentUri);
  }
  if (signal?.aborted) {
    sharedCopies.clear();
    return 'cancelled';
  }
  const mimes = new Set(files.map((f) => f.mime));
  await shareImages(uris, mimes.size === 1 ? files[0]!.mime : 'image/*');
  return 'shared';
}
