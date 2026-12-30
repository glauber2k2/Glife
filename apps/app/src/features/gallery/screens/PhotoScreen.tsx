// Foto aberta: a imagem inteira, passar para as vizinhas (arrastar, botões, setas do teclado), as ações e os detalhes.
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Cloud, Download, FolderMinus, FolderPlus, HardDrive, Images, Maximize2, Pencil, RotateCw, Share2, Smartphone, Trash2 } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, Button, Columns, EmptyState, IconButton, ListGroup, ListItem, NavRow, OverflowMenu, Screen, Section, Text, makeStyles, useColumns, useFrame, usePaneGap } from '@/shared/ui';
import { CAPTION_MAX, type GallerySnapshot, type MediaItem } from '@glife/domain/gallery';

import { FullPhoto } from '../components/FullPhoto';
import { NameSheet } from '../components/NameSheet';
import { PhotoStage } from '../components/PhotoStage';
import { PhotoStrip } from '../components/PhotoStrip';
import { PHOTO_SITUATION, photoState } from '../data/photoState';
import { nearby, neighbor, photoHeading, photoList, sizeText, type PhotoOrigin } from '../data/photoText';
import { usePhotoUri } from '../hooks/usePhotoUri';
import { useGallery, useUploadProgress } from '../hooks/GalleryData';
import { useAlbumSheets, useAlbumViews } from '../hooks/useAlbums';
import { useExport } from '../hooks/useExport';
import { usePhotoActions } from '../hooks/usePhotoActions';

const PER_ROW = 5;
const ROWS_WIDE = 3;
const close = () => goBackOr('/galeria');
const show = (id: string) => router.setParams({ id });

export function PhotoScreen() {
  const { id, album, busca } = useLocalSearchParams<{ id: string; album?: string; busca?: string }>();
  const { data } = useGallery();
  const media = data?.media.find((m) => m.id === id);
  if (data && media) return <OpenedPhoto data={data} media={media} origin={{ album, busca }} />;
  return (
    <Screen header={<BackHeader title="Foto" backLabel="Voltar" fallback="/galeria" />}>
      {data && <EmptyState title="Foto não encontrada" message="Ela pode ter sido excluída em outro aparelho." actionLabel="Ver a galeria" onAction={close} mood="pensando" />}
    </Screen>
  );
}

function OpenedPhoto({ data, media, origin }: { data: GallerySnapshot; media: MediaItem; origin: PhotoOrigin }) {
  const focused = useIsFocused();
  const { wide } = useFrame();
  const list = photoList(data, media.id, origin);
  const ids = list.map((m) => m.id);
  const previous = neighbor(ids, media.id, -1);
  const next = neighbor(ids, media.id, 1);
  const [full, setFull] = useState(false);
  const [naming, setNaming] = useState(false);
  const actions = usePhotoActions();
  const sheets = useAlbumSheets();
  const exporting = useExport();
  const { title, subtitle } = photoHeading(media);
  const album = useAlbumViews().find((a) => a.id === origin.album && a.photos.some((m) => m.id === media.id));
  const share = () => exporting.share([media]);
  const trash = async () => {
    const after = next ?? previous;
    if (!(await actions.trash([media.id]))) return;
    if (after) show(after);
    else close();
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || !focused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      const to = e.key === 'ArrowLeft' ? previous : e.key === 'ArrowRight' ? next : null;
      if (to) show(to);
      else if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [focused, previous, next]);

  return (
    <>
      <Screen
        header={
          <BackHeader
            title={title}
            subtitle={subtitle}
            backLabel="Voltar"
            fallback="/galeria"
            right={
              <>
                {wide && <IconButton icon={Share2} label="Enviar foto" onPress={share} />}
                <OverflowMenu
                  items={[
                    { label: 'Ver inteira', icon: Maximize2, onPress: () => setFull(true) },
                    { label: 'Mudar legenda', icon: Pencil, onPress: () => setNaming(true) },
                    { label: 'Pôr no álbum', icon: FolderPlus, onPress: () => sheets.put([media.id]) },
                    ...(album ? [{ label: 'Tirar do álbum', icon: FolderMinus, onPress: () => void actions.takeFromAlbum(album, [media.id]) }] : []),
                    ...(wide ? [] : [{ label: 'Enviar foto', icon: Share2, onPress: share }]),
                    { label: 'Baixar foto', icon: Download, onPress: () => exporting.save([media]) },
                    { label: 'Mover para a lixeira', icon: Trash2, destructive: true, onPress: () => void trash() },
                  ]}
                />
              </>
            }
          />
        }
      >
        <Body
          list={list}
          current={media.id}
          stage={<PhotoStage media={media} index={ids.indexOf(media.id)} hasPrevious={previous !== null} hasNext={next !== null} onPress={() => setFull(true)} onStep={(step) => show((step === 1 ? next : previous)!)} />}
          details={<Details data={data} media={media} onAlbum={() => sheets.put([media.id])} />}
        />
      </Screen>
      <FullPhoto media={media} visible={full} onClose={() => setFull(false)} />
      <NameSheet visible={naming} title="Mudar legenda" label="Legenda" value={media.caption} maxLength={CAPTION_MAX} optional onSave={(text) => actions.setCaption(media.id, text)} onClose={() => setNaming(false)} />
      {sheets.element}
      {exporting.element}
    </>
  );
}

/** Fica dentro do `Screen`: só ali dá para saber se a folha tem espaço para duas colunas. */
function Body({ list, current, stage, details }: { list: MediaItem[]; current: string; stage: ReactNode; details: ReactNode }) {
  const s = useStyles();
  const two = useColumns();
  const gap = usePaneGap();
  const around = nearby(list.map((m) => m.id), current, two ? PER_ROW * ROWS_WIDE : PER_ROW).map((id) => list.find((m) => m.id === id)!);
  const side = (
    <>
      {details}
      {around.length > 1 && <PhotoStrip photos={around} current={current} onOpen={show} />}
    </>
  );
  if (two) return <Columns side={side}>{stage}</Columns>;
  return (
    <View style={[s.column, { gap }]}>
      {stage}
      {side}
    </View>
  );
}

function Details({ data, media, onAlbum }: { data: GallerySnapshot; media: MediaItem; onAlbum: () => void }) {
  const albums = useAlbumViews().filter((a) => a.photos.some((m) => m.id === media.id));
  const { online, retry } = useGallery();
  const progress = useUploadProgress(media.id);
  const state = photoState(media, data.queue.find((q) => q.id === media.id), online);
  const stuck = state === 'rejected' || state === 'space' || state === 'waiting' || state === 'auth';
  const full = usePhotoUri(media, 'photo').state;
  return (
    <Section title="Detalhes">
      <ListGroup>
        <NavRow icon={Images} module="gallery" label="Álbum" meta={albums.map((a) => a.name).join(', ') || 'Nenhum'} onPress={onAlbum} />
        <ListItem icon={state === 'sent' ? Cloud : Smartphone} module="gallery" title="Envio" subtitle={progress === null ? PHOTO_SITUATION[state] : `Enviando, ${Math.round(progress * 100)}%`} />
        <ListItem icon={HardDrive} module="gallery" title="Tamanho" subtitle={`${sizeText(media.bytes)} · ${media.width} × ${media.height}`} />
      </ListGroup>
      {full === 'offline' && (
        <Text variant="caption" tone="tertiary">
          A foto inteira abre com internet.
        </Text>
      )}
      {stuck && <Button label="Tentar de novo" icon={RotateCw} variant="secondary" size="md" fullWidth onPress={retry} />}
    </Section>
  );
}

const useStyles = makeStyles(() => ({ column: { flexGrow: 1 } }));
