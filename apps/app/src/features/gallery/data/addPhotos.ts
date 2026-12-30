// Adiciona as fotos escolhidas, uma de cada vez (reduzir várias juntas estoura a memória do celular). A que falha vira aviso
// e não derruba as outras.
import type { GalleryRepository } from '@glife/domain/gallery';

import { errorText } from '@/shared/lib/errorText';

import type { MediaFiles } from './mediaFilesCore';
import type { PhotoSource, prepareImage } from './prepareImage';

export async function addPhotos(
  sources: PhotoSource[],
  deps: { userId: string; files: MediaFiles; repo: GalleryRepository; prepare: typeof prepareImage; onAdded?: (id: string) => void; /** cada uma, entrou ou não */ onDone?: () => void; closed?: () => boolean },
): Promise<{ added: string[]; notices: string[] }> {
  const { userId, files, repo, prepare, onAdded, onDone, closed = () => false } = deps;
  const added: string[] = [];
  const notices = new Set<string>();
  for (const source of sources) {
    if (closed()) break;
    try {
      const prepared = await prepare(source, userId, new Date());
      if (closed()) break;
      const { id } = prepared.media;
      await files.savePending(prepared);
      try {
        await repo.add(prepared.media);
      } catch (e) {
        // Sem a linha no banco a foto não existe: não pode voltar sozinha na próxima abertura.
        await files.remove(id).catch(() => undefined);
        throw e;
      }
      added.push(id);
      onAdded?.(id);
    } catch (e) {
      notices.add(errorText(e));
    }
    onDone?.();
  }
  return { added, notices: [...notices] };
}
