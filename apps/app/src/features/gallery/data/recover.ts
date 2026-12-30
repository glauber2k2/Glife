// Na abertura: acerta o que ficou pela metade entre os arquivos, o banco e a fila.
import type { GalleryRepository } from '@glife/domain/gallery';

import type { MediaFiles } from './mediaFilesCore';

/** Devolve quantas fotos voltaram para a fila. */
export async function recoverPending(files: MediaFiles, repo: GalleryRepository): Promise<number> {
  const records = await files.pendingRecords();
  const { media, queue, trashed } = await repo.snapshot();
  const uploaded = new Set(media.filter((m) => m.uploaded_at !== null).map((m) => m.id));
  const known = new Set([...media.map((m) => m.id), ...trashed]);
  const queued = new Set(queue.map((q) => q.id));
  let recovered = 0;
  for (const record of records) {
    const { id } = record;
    if (queued.has(id) && !known.has(id)) {
      // A foto e a fila são gravadas juntas: sem a foto, ela foi excluída de vez (por outro aparelho).
      await repo.leaveQueue(id);
      await files.remove(id);
    } else if (uploaded.has(id)) {
      await files.settle(id);
    } else if (!queued.has(id)) {
      await repo.add(record);
      recovered++;
    }
  }
  return recovered;
}
