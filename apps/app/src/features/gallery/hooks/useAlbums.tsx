import { albumViews, type AlbumView } from '@glife/domain/gallery';
import { Check } from 'lucide-react-native';
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';

import { useToast } from '@/shared/ui';

import { AlbumPicker } from '../components/AlbumPicker';
import { NewAlbumSheet } from '../components/NewAlbumSheet';
import { useGallery } from './GalleryData';
import { usePhotoActions } from './usePhotoActions';

export const openAlbum = (id: string) => router.push({ pathname: '/galeria/album/[id]', params: { id } });

const NONE: AlbumView[] = [];
export function useAlbumViews(): AlbumView[] {
  const { data } = useGallery();
  return useMemo(() => (data ? albumViews(data.albums, data.albumItems, data.media) : NONE), [data]);
}

/** "Pôr no álbum" e "Novo álbum". `onDone`: as fotos entraram num álbum. */
export function useAlbumSheets(onDone?: () => void): { put: (ids: string[]) => void; create: (ids?: string[]) => void; element: ReactNode } {
  const { data, repo } = useGallery();
  const albums = useAlbumViews();
  const actions = usePhotoActions();
  const toast = useToast();
  const [open, setOpen] = useState<'pick' | 'new' | null>(null);
  const [ids, setIds] = useState<string[]>([]);
  const show = (what: 'pick' | 'new', chosen: string[]) => {
    setIds(chosen);
    setOpen(what);
  };
  const close = () => setOpen(null);
  const element = (
    <>
      <AlbumPicker
        visible={open === 'pick'}
        albums={albums}
        count={ids.length}
        onClose={close}
        onPick={(album) => {
          close();
          void actions.putInAlbum(album, ids).then((done) => done && onDone?.());
        }}
        onCreate={() => setOpen('new')}
      />
      <NewAlbumSheet
        visible={open === 'new'}
        media={data?.media ?? []}
        chosen={ids}
        onClose={close}
        onCreate={async (name, photos) => {
          const id = await repo.createAlbum(name, photos);
          close();
          onDone?.();
          toast({ message: 'Álbum criado', icon: Check });
          openAlbum(id);
        }}
      />
    </>
  );
  return { put: (chosen) => show('pick', chosen), create: (chosen = []) => show('new', chosen), element };
}
