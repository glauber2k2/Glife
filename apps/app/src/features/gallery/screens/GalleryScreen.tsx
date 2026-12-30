// Galeria (protótipo aprovado em 29/12/2026): fotos por mês em linhas justificadas, com o envio visível em cada uma.
import { router } from 'expo-router';
import { CloudUpload, Images, MapPinOff, Plus } from 'lucide-react-native';
import { useState } from 'react';

import { BackHeader, Button, Columns, EmptyState, ListGroup, ListItem, Screen, Section, useFrame } from '@/shared/ui';

import { FileDropZone } from '../components/FileDropZone';
import { PhotoGrid } from '../components/PhotoGrid';
import { countText } from '../data/photoText';
import { useGallery } from '../hooks/GalleryData';
import { useAddPhotos } from '../hooks/useAddPhotos';

export function GalleryScreen() {
  const { data, online } = useGallery();
  const { height } = useFrame();
  const adding = useAddPhotos();
  // A rolagem em passos de meia tela: o bastante para montar as próximas fotos sem redesenhar a cada pixel.
  const step = Math.max(1, Math.round(height / 2));
  const [top, setTop] = useState(0);
  const count = data?.media.length;
  return (
    <>
      <Screen
        header={<BackHeader title="Galeria" subtitle={count === undefined ? undefined : countText(count)} backLabel="Voltar" fallback="/" />}
        footer={count ? <Button label="Adicionar" icon={Plus} fullWidth onPress={adding.open} /> : undefined}
        onScroll={(e) => setTop(Math.floor(e.nativeEvent.contentOffset.y / step) * step)}
      >
        {data && (count ? <PhotoGrid data={data} online={online} top={top} onOpen={openPhoto} /> : <FirstTime onAdd={adding.open} />)}
      </Screen>
      <FileDropZone onFiles={adding.addFiles} />
      {adding.element}
    </>
  );
}

const openPhoto = (id: string) => router.push({ pathname: '/galeria/foto/[id]', params: { id } });

function FirstTime({ onAdd }: { onAdd: () => void }) {
  return (
    <Columns
      side={
        <Section title="Como funciona">
          <ListGroup>
            <ListItem icon={CloudUpload} module="gallery" title="Funciona sem internet" subtitle="A foto aparece na hora e sobe depois" />
            <ListItem icon={Images} module="gallery" title="Só entra o que você escolher" subtitle="O Glife não lê o resto das suas fotos" />
            <ListItem icon={MapPinOff} module="gallery" title="O lugar não vai junto" subtitle="A localização é tirada antes de guardar" />
          </ListGroup>
        </Section>
      }
    >
      <EmptyState title="Suas fotos moram aqui" message="A foto do cupom, do almoço ou da viagem, guardada com o resto da sua vida." actionLabel="Adicionar fotos" onAction={onAdd} mood="feliz" />
    </Columns>
  );
}
