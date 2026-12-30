import { ALBUM_NAME_MAX, type MediaItem } from '@glife/domain/gallery';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

import { useFocusOnOpen } from '@/shared/hooks/useFocusOnOpen';
import { errorText } from '@/shared/lib/errorText';
import { Button, Input, Sheet, Text, makeStyles, useFrame } from '@/shared/ui';

import { photoHeading } from '../data/photoText';
import { present, toggle } from '../data/selection';
import { PhotoCheck } from './PhotoCheck';
import { PhotoImage } from './PhotoImage';

export interface NewAlbumSheetProps {
  visible: boolean;
  media: MediaItem[];
  /** já marcadas ao abrir */
  chosen: string[];
  onCreate: (name: string, ids: string[]) => Promise<void>;
  onClose: () => void;
}

export function NewAlbumSheet({ visible, onClose, ...rest }: NewAlbumSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Novo álbum">
      <Form {...rest} />
    </Sheet>
  );
}

function Form({ media, chosen, onCreate }: Omit<NewAlbumSheetProps, 'visible' | 'onClose'>) {
  const s = useStyles();
  const { wide } = useFrame();
  const columns = wide ? 5 : 3;
  const [name, setName] = useState('');
  const [marked, setMarked] = useState<ReadonlySet<string>>(new Set(chosen));
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  // Com as fotos já escolhidas, só falta o nome; sem elas, o teclado cobriria a grade.
  const field = useFocusOnOpen(chosen.length > 0);
  const photos = present(marked, media);
  // As que já vieram marcadas ficam à vista, no começo.
  const [first] = useState(() => new Set(chosen));
  const list = first.size ? [...media.filter((m) => first.has(m.id)), ...media.filter((m) => !first.has(m.id))] : media;
  const ready = !!name.trim() && photos.length > 0;

  const create = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onCreate(name, photos.map((m) => m.id));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };
  return (
    <>
      <Input ref={field} label="Nome" value={name} onChangeText={setName} maxLength={ALBUM_NAME_MAX} returnKeyType="done" onSubmitEditing={() => void create()} error={error} />
      <Text variant="small" tone="secondary" numeric>
        {photos.length ? `Fotos · ${photos.length}` : 'Fotos'}
      </Text>
      <FlatList
        key={columns}
        data={list}
        numColumns={columns}
        keyExtractor={(m) => m.id}
        extraData={marked}
        initialNumToRender={6}
        style={s.list}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <Choice media={item} columns={columns} checked={marked.has(item.id)} onPress={() => setMarked((m) => toggle(m, item.id))} />}
      />
      <Button label="Criar" fullWidth haptic loading={busy} disabled={!ready} onPress={() => void create()} />
    </>
  );
}

function Choice({ media, columns, checked, onPress }: { media: MediaItem; columns: number; checked: boolean; onPress: () => void }) {
  const s = useStyles();
  const { title, subtitle } = photoHeading(media);
  return (
    <View style={[s.cell, { width: `${100 / columns}%` }]}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} aria-checked={checked} accessibilityLabel={`${title}, ${subtitle}`} onPress={onPress} style={s.photo}>
        <PhotoImage media={media} variant="thumb" />
        <View style={s.mark} pointerEvents="none">
          <PhotoCheck checked={checked} />
        </View>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: { flexGrow: 0, flexShrink: 1, minHeight: t.space[0], maxHeight: t.size.photoPick, marginHorizontal: -t.space[1] },
  cell: { aspectRatio: 1, padding: t.space[1] },
  photo: { flex: 1, borderRadius: t.radius.chapterCell, overflow: 'hidden', backgroundColor: t.colors.track },
  mark: { position: 'absolute', left: t.space[1.5], top: t.space[1.5] },
}));
