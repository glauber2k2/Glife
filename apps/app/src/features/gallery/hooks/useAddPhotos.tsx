import { Check } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Linking } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Button, Dialog, useToast } from '@/shared/ui';

import { AddPhotosSheet } from '../components/AddPhotosSheet';
import { fromFile, photoPicker } from '../data/photoPicker';
import type { PhotoSource } from '../data/prepareImage';
import { addedText } from '../data/photoText';
import { useGallery } from './GalleryData';

const NO_ALBUM = 'As fotos estão na galeria, mas não entraram no álbum. Ele pode ter sido excluído.';

type Problem = { kind: 'camera' } | { kind: 'photos'; message: string };

/** Fluxo de adicionar: folha com as opções, avisos do que entrou e do que não entrou. */
export function useAddPhotos({ albumId }: { /** as que entrarem vão também para este álbum */ albumId?: string } = {}): { open: () => void; addFiles: (files: File[]) => void; element: ReactNode } {
  const { add, repo } = useGallery();
  const toast = useToast();
  const [visible, setVisible] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [asking, setAsking] = useState(false);

  const save = async (load: () => Promise<PhotoSource[] | 'denied'>) => {
    try {
      const sources = await load();
      if (sources === 'denied') {
        setProblem({ kind: 'camera' });
        setAsking(true);
        return;
      }
      const { added, notices } = await add(sources);
      if (added.length) toast({ message: addedText(added.length), icon: Check });
      if (added.length && albumId) {
        // As fotos já estão na galeria: um problema só com o álbum não pode esconder isso.
        await repo.addToAlbum(albumId, added).catch(() => notices.push(NO_ALBUM));
      }
      if (notices.length) {
        setProblem({ kind: 'photos', message: notices.join('\n') });
        setAsking(true);
      }
    } catch (e) {
      toast({ message: errorText(e) });
    }
  };
  const close = () => setAsking(false);
  const camera = problem?.kind === 'camera';

  const element = (
    <>
      <AddPhotosSheet
        visible={visible}
        onClose={() => setVisible(false)}
        onPick={(from) => {
          setVisible(false);
          void save(from === 'camera' ? photoPicker.camera : photoPicker.library);
        }}
      />
      <Dialog
        visible={asking}
        onClose={close}
        title={camera ? 'A câmera está bloqueada' : problem?.kind === 'photos' && problem.message === NO_ALBUM ? 'Faltou pôr no álbum' : 'Nem todas as fotos entraram'}
        message={camera ? 'Permita a câmera nas configurações do aparelho para tirar fotos pelo Glife.' : problem?.kind === 'photos' ? problem.message : undefined}
        actions={
          camera ? (
            <>
              <Button label="Agora não" variant="neutral" grow onPress={close} />
              <Button
                label="Configurações"
                grow
                flat
                onPress={() => {
                  close();
                  void Linking.openSettings();
                }}
              />
            </>
          ) : (
            <Button label="Entendi" variant="secondary" grow onPress={close} />
          )
        }
      />
    </>
  );
  return {
    open: () => setVisible(true),
    addFiles: (files) => {
      setVisible(false);
      void save(() => Promise.all(files.map(fromFile)));
    },
    element,
  };
}
