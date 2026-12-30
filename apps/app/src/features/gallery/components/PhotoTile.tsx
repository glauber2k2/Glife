import type { MediaItem, QueueEntry } from '@glife/domain/gallery';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text, makeStyles, riseIn, usePress, useReduceMotion, useTheme } from '@/shared/ui';

import { setFlight } from '../data/flight';
import { PHOTO_BADGE, photoState } from '../data/photoState';
import { photoDate, type Box } from '../data/photoText';
import { useUploadProgress } from '../hooks/GalleryData';
import { useGlide } from '../hooks/useGlide';
import { PhotoImage } from './PhotoImage';
import { UploadRing } from './UploadRing';

export interface PhotoTileProps {
  media: MediaItem;
  entry: QueueEntry | undefined;
  online: boolean;
  box: Box;
  /** ordem na entrada em cascata; null = aparece sem animação (surgiu ao rolar) */
  order: number | null;
  onOpen: (id: string) => void;
}

/** Miniatura no lugar calculado pela grade. Mudar de lugar ou de tamanho é sempre um deslize. */
export function PhotoTile({ media, entry, online, box, order, onOpen }: PhotoTileProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const reduceMotion = useReduceMotion();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [hover, setHover] = useState(false);
  const progress = useUploadProgress(media.id);
  const badge = PHOTO_BADGE[photoState(media, entry, online)];
  const { day, time } = photoDate(media.taken_at);
  const percent = progress === null ? null : `${Math.round(progress * 100)}%`;

  const open = () => {
    const node = ref.current;
    if (!node) return onOpen(media.id);
    node.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setFlight(media.id, { x, y, w, h });
      onOpen(media.id);
    });
  };

  const glide = useGlide();
  const zoom = reduceMotion ? null : { transitionProperty: 'transform', transitionDuration: t.motion.expand, transitionTimingFunction: 'ease-out' as const };
  return (
    <Animated.View
      entering={order === null || reduceMotion ? undefined : riseIn(t.motion.enterOffset, t.motion.standard, order * t.motion.barStagger)}
      style={[s.place, { left: box.x, top: box.y, width: box.w, height: box.h }, glide]}
    >
      <Pressable
        ref={ref}
        accessibilityRole="imagebutton"
        accessibilityLabel={[`Foto de ${day}, ${time}`, percent ? `enviando, ${percent}` : badge].filter(Boolean).join(', ')}
        onPress={open}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={s.fill}
      >
        <Animated.View style={[s.photo, press.style]}>
          <Animated.View style={[s.fill, { transform: [{ scale: hover && !reduceMotion ? t.pressScale.hover : t.pressScale.rest }] }, zoom]}>
            <PhotoImage media={media} variant="thumb" />
          </Animated.View>
          {(percent ?? badge) && (
            <View style={s.badge}>
              {progress !== null && <UploadRing value={progress} />}
              <Text variant="micro" numeric numberOfLines={1} style={s.badgeText}>
                {percent ?? badge}
              </Text>
            </View>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { position: 'absolute' },
  fill: { flex: 1 },
  photo: { flex: 1, borderRadius: t.radius.photo, overflow: 'hidden', backgroundColor: t.colors.track },
  badge: {
    position: 'absolute',
    left: t.space[2],
    bottom: t.space[2],
    maxWidth: '88%',
    height: t.size.photoBadge,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
    paddingHorizontal: t.space[2],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.photoVeil,
  },
  badgeText: { color: t.colors.onPhoto, flexShrink: 1 },
}));
