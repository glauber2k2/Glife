import { monthLabel, planGallery, visibleIn, type MediaItem, type QueueEntry } from '@glife/domain/gallery';
import { localNow } from '@glife/domain/time';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text, makeStyles, useFrame, usePane, useTheme } from '@/shared/ui';

import { countText } from '../data/photoText';
import { useGlide } from '../hooks/useGlide';
import { PhotoTile } from './PhotoTile';

/** Quantas entram em cascata na abertura. */
const CASCADE = 10;

export interface PhotoGridProps {
  media: MediaItem[];
  queue: QueueEntry[];
  online: boolean;
  top: number;
  onOpen?: (id: string) => void;
  onSelect?: (id: string) => void;
  /** null = fora da seleção */
  selected?: ReadonlySet<string> | null;
}
const nothing = () => undefined;

/** Fotos em linhas justificadas, por mês. Só monta as que estão perto da tela (`top`: quanto já rolou). */
export function PhotoGrid({ media, queue, online, top, onOpen = nothing, onSelect, selected = null }: PhotoGridProps) {
  const s = useStyles();
  const t = useTheme();
  const { flat } = usePane();
  const { height } = useFrame();
  const glide = useGlide();
  const [width, setWidth] = useState(0);
  // Depois da primeira leva, quem surge ao rolar aparece direto; foto recém-adicionada continua entrando com movimento.
  const [opening, setOpening] = useState(true);
  useEffect(() => {
    if (!width) return;
    const id = setTimeout(() => setOpening(false), t.motion.grow);
    return () => clearTimeout(id);
  }, [width, t]);

  const byId = useMemo(() => new Map<string, MediaItem>(media.map((m) => [m.id, m])), [media]);
  const entries = useMemo(() => new Map(queue.map((q) => [q.id, q])), [queue]);
  // O encaixe é feito na régua dos tokens; no monitor grande tudo cresce junto.
  const plan = useMemo(
    () => planGallery(media.map((m) => ({ id: m.id, ratio: m.width / m.height, month: localNow(new Date(m.taken_at)).date.slice(0, 7) })), width / t.scale, !flat),
    [media, width, t.scale, flat],
  );
  const shown = visibleIn(plan, top / t.scale, height, height);
  const now = new Date();

  return (
    <View style={{ height: plan.height * t.scale }} onLayout={(e) => e.nativeEvent.layout.width > 0 && setWidth(e.nativeEvent.layout.width)}>
      {plan.months.map((m) => (
        <Animated.View key={m.month} style={[s.month, { left: m.x * t.scale, top: m.y * t.scale, width: m.w * t.scale }, glide]}>
          <Text variant={flat ? 'paneSection' : 'heading'} accessibilityRole="header" numberOfLines={1} style={s.name}>
            {monthLabel(m.month, now)}
          </Text>
          <Text variant="caption" tone="tertiary" numeric numberOfLines={1}>
            {countText(m.count)}
          </Text>
        </Animated.View>
      ))}
      {shown.map((p, i) => (
        <PhotoTile
          key={p.id}
          media={byId.get(p.id)!}
          entry={entries.get(p.id)}
          online={online}
          box={{ x: p.x * t.scale, y: p.y * t.scale, w: p.w * t.scale, h: p.h * t.scale }}
          order={opening ? Math.min(i, CASCADE) : entries.has(p.id) ? 0 : null}
          onOpen={onOpen}
          onSelect={onSelect}
          selected={selected && selected.has(p.id)}
        />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  month: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2], minHeight: t.pane.gapRoomy + t.space[2] },
  name: { flexShrink: 1 },
}));
