// Ações sobre fotos e álbuns, com o aviso e o "Desfazer". Cada uma devolve true se gravou.
import type { AlbumView } from '@glife/domain/gallery';
import { Check, FolderPlus, RotateCcw, Trash2, type LucideIcon } from 'lucide-react-native';
import { useMemo } from 'react';

import { errorText } from '@/shared/lib/errorText';
import { useToast } from '@/shared/ui';

import { useGallery } from './GalleryData';

type Target = Pick<AlbumView, 'id' | 'name'>;

export function usePhotoActions() {
  const { repo, remove } = useGallery();
  const toast = useToast();
  return useMemo(() => {
    const run = async (work: () => Promise<{ message: string; icon?: LucideIcon; undo?: () => Promise<unknown> }>): Promise<boolean> => {
      try {
        const { message, icon = Check, undo } = await work();
        toast({ message, icon, ...(undo && { actionLabel: 'Desfazer', onAction: () => void undo().catch((e: unknown) => toast({ message: errorText(e) })) }) });
        return true;
      } catch (e) {
        toast({ message: errorText(e) });
        return false;
      }
    };
    const many = (n: number, one: string, more: string) => (n === 1 ? `Foto ${one}` : `${n} fotos ${more}`);
    return {
      trash: (ids: string[]) =>
        run(async () => {
          await repo.trash(ids);
          return { message: many(ids.length, 'movida para a lixeira', 'movidas para a lixeira'), icon: Trash2, undo: () => repo.restore(ids) };
        }),
      restore: (ids: string[]) =>
        run(async () => {
          await repo.restore(ids);
          return { message: many(ids.length, 'de volta à galeria', 'de volta à galeria'), icon: RotateCcw, undo: () => repo.trash(ids) };
        }),
      deleteForever: (ids: string[]) => run(async () => ({ message: many(await remove(ids), 'apagada de vez', 'apagadas de vez'), icon: Trash2 })),
      setCaption: (id: string, caption: string) =>
        run(async () => {
          await repo.setCaption(id, caption);
          return { message: caption.trim() ? 'Legenda salva' : 'Foto sem legenda' };
        }),
      putInAlbum: (album: Target, ids: string[]) =>
        run(async () => {
          const added = await repo.addToAlbum(album.id, ids);
          if (!added.length) return { message: ids.length === 1 ? 'Já estava no álbum' : 'Já estavam no álbum' };
          return { message: `No álbum “${album.name}”`, icon: FolderPlus, undo: () => repo.removeFromAlbum(album.id, added) };
        }),
      takeFromAlbum: (album: Target, ids: string[]) =>
        run(async () => {
          await repo.removeFromAlbum(album.id, ids);
          return { message: `Fora do álbum “${album.name}”`, undo: () => repo.addToAlbum(album.id, ids) };
        }),
      renameAlbum: (id: string, name: string) =>
        run(async () => {
          await repo.renameAlbum(id, name);
          return { message: 'Nome salvo' };
        }),
      trashAlbum: (id: string) =>
        run(async () => {
          await repo.trashAlbum(id);
          return { message: 'Álbum excluído. As fotos continuam na galeria', icon: Trash2, undo: () => repo.restoreAlbum(id) };
        }),
    };
  }, [repo, remove, toast]);
}
