// Álbum aberto: colagem das fotos e, com espaço, a lateral com adicionar e detalhes.
import { ALBUM_NAME_MAX, type AlbumView } from '@glife/domain/gallery';
import { router, useLocalSearchParams } from 'expo-router';
import { Calendar, HardDrive, ImagePlus, LayoutGrid, Pencil, Share2, Trash2 } from 'lucide-react-native';
import { useState } from 'react';

import { errorText } from '@/shared/lib/errorText';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, Columns, EmptyState, IconButton, ListGroup, ListItem, NavRow, OverflowMenu, Screen, Section, useFrame, useToast } from '@/shared/ui';
import { widgetStore, widgetsSupported } from '@/shared/widgets';

import { AlbumPhotos } from '../components/AlbumPhotos';
import { FileDropZone } from '../components/FileDropZone';
import { NameSheet } from '../components/NameSheet';
import { countText, periodText, sizeText } from '../data/photoText';
import { useGallery } from '../hooks/GalleryData';
import { useAddPhotos } from '../hooks/useAddPhotos';
import { useAlbumViews } from '../hooks/useAlbums';
import { useExport } from '../hooks/useExport';
import { usePhotoActions } from '../hooks/usePhotoActions';

const ALBUMS = '/galeria?aba=albuns';

export function AlbumScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useGallery();
  const album = useAlbumViews().find((a) => a.id === id);
  if (album) return <OpenedAlbum key={id} album={album} />;
  return (
    <Screen header={<BackHeader title="Álbum" backLabel="Voltar" fallback={ALBUMS} />}>
      {data && <EmptyState title="Álbum não encontrado" message="Ele pode ter sido excluído em outro aparelho." actionLabel="Ver os álbuns" onAction={() => goBackOr(ALBUMS)} mood="pensando" />}
    </Screen>
  );
}

function OpenedAlbum({ album }: { album: AlbumView }) {
  const { data, online } = useGallery();
  const { height, wide } = useFrame();
  const adding = useAddPhotos({ albumId: album.id });
  const exporting = useExport();
  const actions = usePhotoActions();
  const [renaming, setRenaming] = useState(false);
  const step = Math.max(1, Math.round(height / 2));
  const [top, setTop] = useState(0);
  const { photos } = album;
  const period = periodText(photos);
  const share = () => exporting.share(photos);
  const toast = useToast();
  const showInWidget = () =>
    void widgetStore.choose({ album: album.id }).then(
      () => toast({ message: 'Este álbum aparece no widget Álbum.', icon: LayoutGrid }),
      (e: unknown) => toast({ message: errorText(e) }),
    );
  return (
    <>
      <Screen
        header={
          <BackHeader
            title={album.name}
            subtitle={[countText(photos.length), period].filter(Boolean).join(' · ')}
            backLabel="Voltar"
            fallback={ALBUMS}
            right={
              <>
                {wide && photos.length > 0 && <IconButton icon={Share2} label="Enviar álbum" onPress={share} />}
                <OverflowMenu
                  items={[
                    { label: 'Adicionar fotos', icon: ImagePlus, onPress: adding.open },
                    { label: 'Mudar nome', icon: Pencil, onPress: () => setRenaming(true) },
                    ...(widgetsSupported ? [{ label: 'Mostrar no widget', icon: LayoutGrid, onPress: showInWidget }] : []),
                    ...(photos.length ? [{ label: 'Enviar álbum', icon: Share2, onPress: share }] : []),
                    {
                      label: 'Excluir álbum',
                      icon: Trash2,
                      destructive: true,
                      onPress: () => void actions.trashAlbum(album.id).then((done) => done && goBackOr(ALBUMS)),
                    },
                  ]}
                />
              </>
            }
          />
        }
        onScroll={(e) => setTop(Math.floor(e.nativeEvent.contentOffset.y / step) * step)}
      >
        {photos.length ? (
          <Columns
            follow
            side={
              <>
                <ListGroup>
                  <NavRow icon={ImagePlus} module="gallery" label="Adicionar fotos" meta="Entram neste álbum e na galeria" onPress={adding.open} />
                </ListGroup>
                <Section title="Detalhes">
                  <ListGroup>
                    <ListItem icon={Calendar} module="gallery" title="Período" subtitle={period} />
                    <ListItem icon={HardDrive} module="gallery" title="Tamanho" subtitle={sizeText(photos.reduce((sum, m) => sum + m.bytes, 0))} />
                  </ListGroup>
                </Section>
              </>
            }
          >
            <AlbumPhotos
              photos={photos}
              queue={data?.queue ?? []}
              online={online}
              top={top}
              onOpen={(id) => router.push({ pathname: '/galeria/foto/[id]', params: { id, album: album.id } })}
            />
          </Columns>
        ) : (
          <EmptyState title="Este álbum está vazio" message="Adicione fotos novas ou escolha na galeria as que já estão guardadas." actionLabel="Adicionar fotos" onAction={adding.open} mood="feliz" />
        )}
      </Screen>
      <FileDropZone onFiles={adding.addFiles} />
      {adding.element}
      {exporting.element}
      <NameSheet visible={renaming} title="Mudar nome do álbum" label="Nome" value={album.name} maxLength={ALBUM_NAME_MAX} onSave={(name) => actions.renameAlbum(album.id, name)} onClose={() => setRenaming(false)} />
    </>
  );
}
