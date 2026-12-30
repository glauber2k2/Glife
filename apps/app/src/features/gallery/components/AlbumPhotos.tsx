import { planAlbum, visibleIn, type MediaItem, type QueueEntry } from '@glife/domain/gallery';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { useColumns, useFrame, usePane, useTheme } from '@/shared/ui';

import { PhotoTile } from './PhotoTile';

const CASCADE = 10;

/** Fotos do álbum: poucas viram colagem na área livre; muitas, linhas justificadas. `top`: quanto a tela já rolou. */
export function AlbumPhotos({ photos, queue, online, top, onOpen }: { photos: MediaItem[]; queue: QueueEntry[]; online: boolean; top: number; onOpen: (id: string) => void }) {
  const t = useTheme();
  const { flat } = usePane();
  const { height } = useFrame();
  const two = useColumns();
  const [width, setWidth] = useState(0);
  const w = width / t.scale;
  // O que sobra da folha embaixo do cabeçalho; no celular e no tablet, a proporção que deixa os detalhes à vista.
  const room = height - t.pane.headerHeight - 2 * t.pane.gutter;
  const area = two ? Math.max(t.size.photoStageMin, room) : flat ? Math.max(w * 0.86, Math.min(w * 1.3, room * 0.6)) : w * t.size.albumCover;
  const plan = useMemo(() => planAlbum(photos.map((m) => ({ id: m.id, ratio: m.width / m.height })), w, area, !flat), [photos, w, area, flat]);
  const byId = useMemo(() => new Map(photos.map((m) => [m.id, m])), [photos]);
  return (
    <View style={{ height: plan.height * t.scale }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {visibleIn(plan, top / t.scale, height, height).map((p, i) => (
        <PhotoTile
          key={p.id}
          media={byId.get(p.id)!}
          entry={queue.find((q) => q.id === p.id)}
          online={online}
          box={{ x: p.x * t.scale, y: p.y * t.scale, w: p.w * t.scale, h: p.h * t.scale }}
          order={Math.min(i, CASCADE)}
          onOpen={onOpen}
        />
      ))}
    </View>
  );
}
