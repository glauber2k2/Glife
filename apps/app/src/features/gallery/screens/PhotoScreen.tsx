// Foto aberta: a imagem inteira, passar para as vizinhas (arrastar, botões, setas do teclado) e a situação do envio.
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { Cloud, HardDrive, RotateCw, Smartphone } from 'lucide-react-native';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, Button, Columns, EmptyState, ListGroup, ListItem, Screen, Section, Text, makeStyles, useColumns, usePaneGap } from '@/shared/ui';
import type { GallerySnapshot, MediaItem } from '@glife/domain/gallery';

import { PhotoStage } from '../components/PhotoStage';
import { PhotoStrip } from '../components/PhotoStrip';
import { PHOTO_SITUATION, photoState } from '../data/photoState';
import { nearby, neighbor, photoDate, sizeText } from '../data/photoText';
import { usePhotoUri } from '../hooks/usePhotoUri';
import { useGallery, useUploadProgress } from '../hooks/GalleryData';

const PER_ROW = 5;
const ROWS_WIDE = 3;
const close = () => goBackOr('/galeria');
const show = (id: string) => router.setParams({ id });

export function PhotoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useGallery();
  const media = data?.media.find((m) => m.id === id);
  const date = media && photoDate(media.taken_at);
  return (
    <Screen header={<BackHeader title={date?.short ?? 'Foto'} subtitle={date?.time} backLabel="Voltar" fallback="/galeria" />}>
      {data && (media ? <OpenedPhoto data={data} media={media} /> : <EmptyState title="Foto não encontrada" message="Ela pode ter sido excluída em outro aparelho." actionLabel="Ver a galeria" onAction={close} mood="pensando" />)}
    </Screen>
  );
}

function OpenedPhoto({ data, media }: { data: GallerySnapshot; media: MediaItem }) {
  const s = useStyles();
  const two = useColumns();
  const gap = usePaneGap();
  const focused = useIsFocused();
  const ids = data.media.map((m) => m.id);
  const previous = neighbor(ids, media.id, -1);
  const next = neighbor(ids, media.id, 1);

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

  const stage = <PhotoStage media={media} index={ids.indexOf(media.id)} hasPrevious={previous !== null} hasNext={next !== null} onStep={(step) => show((step === 1 ? next : previous)!)} />;
  const around = nearby(ids, media.id, two ? PER_ROW * ROWS_WIDE : PER_ROW).map((id) => data.media.find((m) => m.id === id)!);
  const side = (
    <>
      <Details data={data} media={media} />
      {around.length > 1 && <PhotoStrip photos={around} current={media.id} onOpen={show} />}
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

function Details({ data, media }: { data: GallerySnapshot; media: MediaItem }) {
  const { online, retry } = useGallery();
  const progress = useUploadProgress(media.id);
  const state = photoState(media, data.queue.find((q) => q.id === media.id), online);
  const stuck = state === 'rejected' || state === 'space' || state === 'waiting' || state === 'auth';
  const full = usePhotoUri(media, 'photo').state;
  return (
    <Section title="Detalhes">
      <ListGroup>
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
