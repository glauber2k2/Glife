import type { MediaItem } from '@glife/domain/gallery';
import { Images } from 'lucide-react-native';
import { View } from 'react-native';

import { ModuleIcon, makeStyles } from '@/shared/ui';

import { PhotoImage } from './PhotoImage';

/** Capa: até três fotos, a mais nova maior. */
export function AlbumCover({ photos }: { photos: MediaItem[] }) {
  const s = useStyles();
  const [first, ...rest] = photos.slice(0, 3);
  if (!first) {
    return (
      <View style={[s.cover, s.empty]}>
        <ModuleIcon icon={Images} size="lg" />
      </View>
    );
  }
  return (
    <View style={s.cover}>
      <View style={s.main}>
        <PhotoImage media={first} variant="thumb" />
      </View>
      {rest.length > 0 && (
        <View style={s.side}>
          {rest.map((m) => (
            <View key={m.id} style={s.small}>
              <PhotoImage media={m} variant="thumb" />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Capa pequena das listas (a mais nova, no tamanho do bloco de ícone). */
export function AlbumThumb({ photos }: { photos: MediaItem[] }) {
  const s = useStyles();
  if (!photos[0]) return <ModuleIcon icon={Images} module="gallery" />;
  return (
    <View style={s.thumb}>
      <PhotoImage media={photos[0]} variant="thumb" quiet />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { width: '100%', aspectRatio: t.size.albumCover, flexDirection: 'row', gap: t.space[1], borderRadius: t.radius.photoStage, overflow: 'hidden' },
  empty: { alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.track },
  main: { flex: 2, backgroundColor: t.colors.track },
  side: { flex: 1, gap: t.space[1] },
  small: { flex: 1, backgroundColor: t.colors.track },
  thumb: { width: t.size.moduleIcon, height: t.size.moduleIcon, borderRadius: t.radius.icon, overflow: 'hidden', backgroundColor: t.colors.track },
}));
