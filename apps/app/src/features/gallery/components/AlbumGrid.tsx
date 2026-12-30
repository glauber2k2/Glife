import type { AlbumView } from '@glife/domain/gallery';
import { FolderPlus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { ModuleIcon, Reveal, Text, makeStyles, useColumns, usePane, usePress } from '@/shared/ui';

import { countText } from '../data/photoText';
import { AlbumCover } from './AlbumCover';

/** Capas em duas colunas (três na folha larga), com "Novo álbum" no fim. */
export function AlbumGrid({ albums, onOpen, onCreate }: { albums: AlbumView[]; onOpen: (id: string) => void; onCreate: () => void }) {
  const s = useStyles();
  const { flat } = usePane();
  const cell = useColumns() ? s.third : s.half;
  return (
    <Reveal>
      <View style={[s.grid, flat && s.gridPane]}>
        {albums.map((a) => (
          <View key={a.id} style={[cell, s.cell, flat && s.cellPane]}>
            <Tile title={a.name} caption={countText(a.photos.length)} onPress={() => onOpen(a.id)}>
              <AlbumCover photos={a.photos} />
            </Tile>
          </View>
        ))}
        <View style={[cell, s.cell, flat && s.cellPane]}>
          <Tile title="Novo álbum" caption="Escolha as fotos" onPress={onCreate}>
            <View style={[s.create, flat && s.createPane]}>
              <ModuleIcon icon={FolderPlus} module="gallery" size="lg" />
            </View>
          </Tile>
        </View>
      </View>
    </Reveal>
  );
}

function Tile({ title, caption, onPress, children }: { title: string; caption: string; onPress: () => void; children: ReactNode }) {
  const s = useStyles();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${title}, ${caption}`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.tile, press.style]}>
        {children}
        <View style={s.texts}>
          <Text variant="emphasis" numberOfLines={1}>
            {title}
          </Text>
          <Text variant="caption" tone="tertiary" numeric numberOfLines={1}>
            {caption}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  /** o vão fica dentro das casas: a última linha não estica */
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1.5], rowGap: t.space[5] },
  gridPane: { marginHorizontal: -t.space[2.5], rowGap: t.space[6] },
  cell: { paddingHorizontal: t.space[1.5] },
  cellPane: { paddingHorizontal: t.space[2.5] },
  half: { width: '50%' },
  third: { width: '33.3333%' },
  tile: { gap: t.space[2.5] },
  texts: { paddingHorizontal: t.space[0.5] },
  create: { width: '100%', aspectRatio: t.size.albumCover, alignItems: 'center', justifyContent: 'center', borderRadius: t.radius.photoStage, backgroundColor: t.colors.card },
  createPane: { backgroundColor: t.colors.bg },
}));
