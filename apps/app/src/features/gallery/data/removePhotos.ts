// Exclusão definitiva: primeiro os arquivos do aparelho, depois a linha. Ao contrário, o app fechando no meio deixaria o
// registro da foto pendente, e a abertura seguinte a traria de volta.
import type { GalleryRepository } from '@glife/domain/gallery';

import type { MediaFiles } from './mediaFilesCore';

/** Só o que está na lixeira. Devolve os ids apagados. */
export async function removePhotos(ids: string[], { repo, files }: { repo: GalleryRepository; files: MediaFiles }): Promise<string[]> {
  const trashed = new Set((await repo.snapshot()).trashed);
  const targets = ids.filter((id) => trashed.has(id));
  for (const id of targets) await files.remove(id);
  return targets.length ? repo.deleteForever(targets) : [];
}
