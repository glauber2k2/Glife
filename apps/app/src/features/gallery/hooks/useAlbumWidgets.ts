import type { AlbumView } from '@glife/domain/gallery';
import { useEffect, useMemo, useState } from 'react';

import { useWidgetChoice, type AlbumSlice } from '@/shared/widgets';

import { usePhotoLoader, useGallery } from './GalleryData';
import { useAlbumViews } from './useAlbums';

/** Fotos em rodízio no widget (a miniatura de cada uma fica no aparelho). */
const PHOTOS = 12;

/** O escolhido em "Mostrar no widget" ou, sem escolha, o da foto mais nova. */
export function pickAlbum(albums: readonly AlbumView[], chosen: string | null): AlbumView | null {
  const newest = (a: AlbumView) => a.photos[0]?.taken_at ?? '';
  return albums.find((a) => a.id === chosen) ?? [...albums].sort((a, b) => (newest(a) < newest(b) ? 1 : newest(a) > newest(b) ? -1 : 0))[0] ?? null;
}

/** Só com sessão. null antes da primeira leitura. */
export function useAlbumWidgets(): AlbumSlice | null {
  const { data, online } = useGallery();
  const albums = useAlbumViews();
  const loader = usePhotoLoader();
  const choice = useWidgetChoice();
  const album = useMemo(() => (choice ? pickAlbum(albums, choice.album) : null), [albums, choice]);
  const [slice, setSlice] = useState<AlbumSlice | null>(null);
  useEffect(() => {
    if (!data || !choice || !loader) return;
    let active = true;
    void Promise.all(
      (album?.photos ?? []).slice(0, PHOTOS).map(async (m) => {
        const { uri } = await loader.load(m.id, 'thumb', m.uploaded_at !== null);
        return uri ? [{ uri, ratio: m.width / m.height }] : [];
      }),
    ).then((photos) => active && setSlice({ album: album ? { id: album.id, name: album.name, count: album.photos.length, photos: photos.flat() } : null }));
    return () => {
      active = false;
    };
  }, [data, choice, loader, album, online]);
  return slice;
}
