// Lixeira das fotos: 30 dias para voltar atrás; depois o app apaga de vez, aqui e na nuvem.
import { RotateCcw, Trash2 } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { View } from 'react-native';

import { useDismiss } from '@/shared/hooks/useDismiss';
import { Alert, BackHeader, Button, Dialog, EmptyState, Screen, SelectionBar, makeStyles, useFrame } from '@/shared/ui';

import { PhotoGrid } from '../components/PhotoGrid';
import { countText, trashText } from '../data/photoText';
import { present, selectionTitle, toggle } from '../data/selection';
import { useGallery } from '../hooks/GalleryData';
import { usePhotoActions } from '../hooks/usePhotoActions';
import { BarSpace } from './GalleryScreen';

export function PhotoTrashScreen() {
  const s = useStyles();
  const { data, online } = useGallery();
  const { height } = useFrame();
  const actions = usePhotoActions();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [target, setTarget] = useState({ title: '', message: '' });
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  /** O alvo congela na pergunta: a seleção pode mudar com a janela aberta (sincronização) ou fechando (toque duplo). */
  const pending = useRef<string[]>([]);
  const step = Math.max(1, Math.round(height / 2));
  const [top, setTop] = useState(0);
  const trash = data?.trash;
  // Por mês, como na galeria.
  const photos = useMemo(() => [...(trash ?? [])].sort((a, b) => Date.parse(b.taken_at) - Date.parse(a.taken_at)), [trash]);
  const chosen = present(selected, photos);
  const some = chosen.length > 0;
  const clear = () => setSelected(new Set());
  useDismiss(some, clear);

  const ask = () => {
    const doomed = some ? chosen : photos;
    pending.current = doomed.map((m) => m.id);
    setTarget({ title: some ? 'Apagar de vez?' : 'Esvaziar lixeira?', message: trashText(doomed) });
    setAsking(true);
  };
  const close = () => {
    pending.current = [];
    setAsking(false);
  };
  const remove = async () => {
    // Cada pergunta vale uma vez só.
    const ids = pending.current;
    pending.current = [];
    if (!ids.length) return;
    setBusy(true);
    const done = await actions.deleteForever(ids);
    setBusy(false);
    if (!done) {
      pending.current = ids;
      return;
    }
    setAsking(false);
    clear();
  };
  return (
    <View style={s.fill}>
      <Screen
        header={<BackHeader title="Lixeira das fotos" subtitle={some ? selectionTitle(chosen.length) : trash && countText(photos.length)} backLabel="Voltar" fallback="/galeria" />}
        tabBar={some}
        footer={photos.length && !some ? <Button label="Esvaziar lixeira" icon={Trash2} variant="secondary" fullWidth onPress={ask} /> : undefined}
        onScroll={(e) => setTop(Math.floor(e.nativeEvent.contentOffset.y / step) * step)}
      >
        {data &&
          (photos.length ? (
            <>
              <Alert tone="neutral">As fotos ficam aqui por 30 dias e depois são apagadas de vez. Toque numa foto para restaurar ou apagar.</Alert>
              <PhotoGrid media={photos} queue={data.queue} online={online} top={top} selected={selected} onSelect={(id) => setSelected((now) => toggle(now, id))} />
              {some && <BarSpace />}
            </>
          ) : (
            <EmptyState title="Lixeira vazia" message="O que você excluir fica aqui por 30 dias." mood="dormindo" />
          ))}
      </Screen>
      {some && (
        <SelectionBar
          disabled={busy}
          actions={[
            { label: 'Restaurar', icon: RotateCcw, onPress: () => void actions.restore(chosen.map((m) => m.id)).then((done) => done && clear()) },
            { label: 'Apagar de vez', icon: Trash2, destructive: true, onPress: ask },
          ]}
        />
      )}
      <Dialog
        visible={asking}
        onClose={close}
        title={target.title}
        message={target.message}
        actions={
          <>
            <Button label="Cancelar" variant="neutral" grow onPress={close} />
            <Button label="Apagar de vez" variant="danger" grow loading={busy} onPress={() => void remove()} />
          </>
        }
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({ fill: { flex: 1 } }));
