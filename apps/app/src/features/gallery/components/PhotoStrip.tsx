import type { MediaItem } from '@glife/domain/gallery';
import { Pressable, View } from 'react-native';

import { makeStyles } from '@/shared/ui';

import { photoDate } from '../data/photoText';
import { PhotoImage } from './PhotoImage';

/** Fotos em volta da aberta, cinco por linha; o anel marca a atual. */
export function PhotoStrip({ photos, current, onOpen }: { photos: MediaItem[]; current: string; onOpen: (id: string) => void }) {
  const s = useStyles();
  return (
    <View style={s.grid}>
      {photos.map((m) => {
        const { day, time } = photoDate(m.taken_at);
        const on = m.id === current;
        return (
          <View key={m.id} style={s.cell}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Foto de ${day}, ${time}`} accessibilityState={{ selected: on }} onPress={() => onOpen(m.id)} style={[s.ring, on && s.ringOn]}>
              <View style={[s.photo, !on && s.off]}>
                <PhotoImage media={m} variant="thumb" />
              </View>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  /** as bordas do anel alinham com o resto da coluna */
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[0.5], rowGap: t.space[0.5] },
  cell: { width: '20%', aspectRatio: 1 },
  /** o lugar do anel fica reservado: marcar não mexe no tamanho */
  ring: { flex: 1, padding: t.size.selectedRing, borderWidth: t.size.selectedRing, borderColor: 'transparent', borderRadius: t.radius.fieldLarge },
  ringOn: { borderColor: t.colors.accent },
  photo: { flex: 1, borderRadius: t.radius.chapterCell, overflow: 'hidden', backgroundColor: t.colors.track },
  off: { opacity: t.opacity.dot },
}));
