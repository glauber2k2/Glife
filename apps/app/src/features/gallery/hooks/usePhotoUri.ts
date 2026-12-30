import type { MediaItem } from '@glife/domain/gallery';
import { useCallback, useEffect, useState } from 'react';

import { useSyncOnline } from '@/shared/lib/powersync';

import type { Variant } from '../data/mediaFilesCore';
import type { LoadedPhoto } from '../data/photoLoader';
import { usePhotoLoader } from './GalleryData';

export type PhotoUri = (LoadedPhoto | { state: 'loading'; uri: null }) & {
  /** a imagem não abriu (o arquivo mudou de pasta ao terminar o envio): procura de novo, uma vez */
  onError: () => void;
};

const LOADING = { state: 'loading', uri: null } as const;

/** Endereço da imagem para mostrar: do aparelho ou baixada agora. Volta a procurar quando a internet volta. */
export function usePhotoUri(media: Pick<MediaItem, 'id' | 'uploaded_at'>, variant: Variant): PhotoUri {
  const loader = usePhotoLoader();
  const online = useSyncOnline();
  const { id } = media;
  const uploaded = media.uploaded_at !== null;
  const key = `${variant}/${id}`;
  const [found, setFound] = useState<{ key: string; photo: LoadedPhoto } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const failed = failedKey === key;
  const ready = found?.key === key && found.photo.state === 'ready' && !failed;

  useEffect(() => {
    if (!loader || ready) return;
    let current = true;
    void loader.load(id, variant, uploaded).then((photo) => current && setFound({ key, photo }));
    return () => {
      current = false;
    };
    // `ready` fora: achar a imagem não pode repetir a busca.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loader, id, variant, uploaded, online, key, failed]);

  const onError = useCallback(() => setFailedKey(key), [key]);
  return { ...(found?.key === key ? found.photo : LOADING), onError };
}
