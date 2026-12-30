// Galeria (protótipo aprovado em 29/12/2026): fotos por mês e álbuns; busca e seleção acontecem na mesma grade.
import { findPhotos, type GallerySnapshot } from '@glife/domain/gallery';
import { router, useLocalSearchParams } from 'expo-router';
import { ChevronLeft, CloudUpload, FolderPlus, Images, MapPinOff, Plus, Search, Share2, SquareCheck, Trash2, X } from 'lucide-react-native';
import { useDeferredValue, useEffect, useEffectEvent, useRef, useState } from 'react';
import { View } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

import { useDismiss } from '@/shared/hooks/useDismiss';
import { BackHeader, Button, Columns, EmptyState, IconButton, ListGroup, ListItem, OverflowMenu, Screen, SearchField, Section, SegmentedControl, SelectionBar, makeStyles, useFrame, usePane } from '@/shared/ui';

import { AlbumGrid } from '../components/AlbumGrid';
import { AlbumThumb } from '../components/AlbumCover';
import { FileDropZone } from '../components/FileDropZone';
import { PhotoGrid } from '../components/PhotoGrid';
import { albumCountText, countText } from '../data/photoText';
import { present, selectionTitle, toggle } from '../data/selection';
import { useGallery } from '../hooks/GalleryData';
import { useAddPhotos } from '../hooks/useAddPhotos';
import { openAlbum, useAlbumSheets, useAlbumViews } from '../hooks/useAlbums';
import { useExport } from '../hooks/useExport';
import { usePhotoActions } from '../hooks/usePhotoActions';

type Tab = 'fotos' | 'albuns';
const TABS = [
  { value: 'fotos', label: 'Fotos' },
  { value: 'albuns', label: 'Álbuns' },
] as const;

export function GalleryScreen() {
  const s = useStyles();
  const { data, online } = useGallery();
  const { height } = useFrame();
  const tab: Tab = useLocalSearchParams<{ aba?: string }>().aba === 'albuns' ? 'albuns' : 'fotos';
  const [selected, setSelected] = useState<ReadonlySet<string> | null>(null);
  /** null = fora da busca */
  const [query, setQuery] = useState<string | null>(null);
  const sent = useDeferredValue(query);
  const leaveSelection = () => setSelected(null);

  const albums = useAlbumViews();
  const adding = useAddPhotos();
  // `adicionar=1` (atalho "Foto" do widget): a folha de adicionar já aberta.
  const { adicionar } = useLocalSearchParams<{ adicionar?: string }>();
  const openAdding = useEffectEvent(adding.open);
  useEffect(() => {
    if (adicionar !== '1' || !data) return;
    openAdding();
    router.setParams({ adicionar: undefined });
  }, [adicionar, data]);
  const actions = usePhotoActions();
  const sheets = useAlbumSheets(leaveSelection);
  const exporting = useExport();

  const selecting = selected !== null;
  const searching = query !== null && !selecting;
  useDismiss(searching, () => setQuery(null));
  useDismiss(selecting, leaveSelection);

  const all = data?.media ?? [];
  const found = findPhotos(all, albums, sent ?? '');
  const photos = query === null ? all : found.photos;
  const chosen = selected ? present(selected, photos) : [];
  const ids = chosen.map((m) => m.id);
  const everything = chosen.length > 0 && chosen.length === photos.length;

  // Cada aba guarda a própria rolagem. Passos de meia tela: o bastante para montar as próximas fotos sem redesenhar a cada pixel.
  const step = Math.max(1, Math.round(height / 2));
  const [top, setTop] = useState(0);
  const scroller = useRef<KeyboardAwareScrollViewRef>(null);
  const places = useRef<Record<Tab, number>>({ fotos: 0, albuns: 0 });
  useEffect(() => {
    const y = places.current[tab];
    const frame = requestAnimationFrame(() => scroller.current?.scrollTo({ y, animated: false }));
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  const showTab = (next: Tab) => router.setParams({ aba: next === 'albuns' ? 'albuns' : undefined });
  const search = (on: boolean) => {
    setQuery(on ? '' : null);
    if (on && tab === 'albuns') showTab('fotos');
  };

  const header = selecting ? (
    <BackHeader
      title={selectionTitle(chosen.length)}
      left={<IconButton icon={X} label="Sair da seleção" onPress={leaveSelection} />}
      right={<Button label={everything ? 'Nenhuma' : 'Todas'} variant="ghost" size="sm" selfAlign="center" onPress={() => setSelected(new Set(everything ? [] : photos.map((m) => m.id)))} />}
    />
  ) : searching ? (
    <BackHeader title="Buscar fotos" subtitle={countText(photos.length)} left={<IconButton icon={ChevronLeft} label="Sair da busca" onPress={() => search(false)} />} />
  ) : (
    <BackHeader
      title="Galeria"
      subtitle={data ? (tab === 'albuns' ? albumCountText(albums.length) : countText(all.length)) : undefined}
      backLabel="Voltar"
      fallback="/"
      right={
        !!data && (
          <>
            {all.length > 0 && <IconButton icon={Search} label="Buscar fotos" onPress={() => search(true)} />}
            <OverflowMenu
              items={[
                ...(all.length
                  ? [
                      {
                        label: 'Selecionar fotos',
                        icon: SquareCheck,
                        onPress: () => {
                          showTab('fotos');
                          setSelected(new Set());
                        },
                      },
                      { label: 'Novo álbum', icon: FolderPlus, onPress: () => sheets.create() },
                    ]
                  : []),
                { label: 'Lixeira das fotos', icon: Trash2, separated: all.length > 0, onPress: () => router.push('/galeria/lixeira') },
              ]}
            />
          </>
        )
      }
    />
  );
  const toolbar = searching ? (
    <SearchField value={query} onChangeText={setQuery} placeholder="Legenda ou álbum" autoFocus clearable shape="field" />
  ) : !selecting && (all.length > 0 || albums.length > 0) ? (
    <SegmentedControl label="Ver" shape="block" options={TABS} value={tab} onChange={showTab} />
  ) : undefined;

  const onAlbums = tab === 'albuns' && !selecting && !searching;
  const nothingFound = searching && !photos.length && !found.albums.length;
  return (
    <View style={s.fill}>
      <Screen
        scrollRef={scroller}
        header={header}
        toolbar={toolbar}
        tabBar={selecting}
        footer={all.length && !selecting && !searching ? <Button label="Adicionar" icon={Plus} fullWidth onPress={adding.open} /> : undefined}
        onScroll={(e) => {
          const { y } = e.nativeEvent.contentOffset;
          places.current[tab] = y;
          if (tab === 'fotos') setTop(Math.floor(y / step) * step);
        }}
      >
        {data && (
          <>
            {!all.length && !onAlbums && <FirstTime onAdd={adding.open} />}
            {searching && found.albums.length > 0 && (
              <Section title={found.albums.length === 1 ? 'Álbum' : 'Álbuns'}>
                <ListGroup>
                  {found.albums.map((a) => (
                    <ListItem key={a.id} leading={<AlbumThumb photos={a.photos} />} title={a.name} subtitle={countText(a.photos.length)} onPress={() => openAlbum(a.id)} />
                  ))}
                </ListGroup>
              </Section>
            )}
            {nothingFound && <EmptyState title={`Nenhuma foto com “${(sent ?? '').trim()}”`} message="A busca olha a legenda e o nome do álbum." mood="pensando" />}
            {/* A mesma grade fica montada nas três formas: as fotos deslizam para o novo encaixe. */}
            <View style={onAlbums && s.hidden}>
              <PhotoGrid
                media={photos}
                queue={data.queue}
                online={online}
                top={top}
                selected={selected}
                onOpen={(id) => router.push({ pathname: '/galeria/foto/[id]', params: { id, ...(query?.trim() && { busca: query.trim() }) } })}
                onSelect={(id) => setSelected((now) => toggle(now ?? new Set(), id))}
              />
            </View>
            {onAlbums && <Albums data={data} onAdd={adding.open} onCreate={() => sheets.create()} />}
            {selecting && <BarSpace />}
          </>
        )}
      </Screen>
      {selecting && (
        <SelectionBar
          disabled={!ids.length}
          actions={[
            { label: 'Pôr no álbum', icon: FolderPlus, onPress: () => sheets.put(ids) },
            { label: 'Enviar', icon: Share2, onPress: () => exporting.share(chosen) },
            { label: 'Lixeira', icon: Trash2, destructive: true, onPress: () => void actions.trash(ids).then((done) => done && leaveSelection()) },
          ]}
        />
      )}
      <FileDropZone onFiles={adding.addFiles} />
      {adding.element}
      {sheets.element}
      {exporting.element}
    </View>
  );
}

function Albums({ data, onAdd, onCreate }: { data: GallerySnapshot; onAdd: () => void; onCreate: () => void }) {
  const albums = useAlbumViews();
  if (albums.length) return <AlbumGrid albums={albums} onOpen={openAlbum} onCreate={onCreate} />;
  const empty = !data.media.length;
  return (
    <EmptyState
      title="Junte as fotos de um assunto"
      message={empty ? 'Adicione a primeira foto para começar um álbum.' : 'Uma viagem, uma reforma, os cupons do mês: cada uma no seu álbum.'}
      actionLabel={empty ? 'Adicionar fotos' : 'Novo álbum'}
      onAction={empty ? onAdd : onCreate}
      mood="feliz"
    />
  );
}

/** Na folha, a última linha da grade para acima da barra da seleção (no celular o `tabBar` da tela já reserva). */
export function BarSpace() {
  const s = useStyles();
  return usePane().flat ? <View style={s.barSpace} /> : null;
}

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

const useStyles = makeStyles((t) => ({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  barSpace: { height: t.size.tabBar },
}));
