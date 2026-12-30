import type { MediaItem, QueueEntry } from '@glife/domain/gallery';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, View, type GestureResponderEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { Text, makeStyles, riseIn, usePress, useReduceMotion, useTheme } from '@/shared/ui';

import { setFlight } from '../data/flight';
import { PHOTO_BADGE, photoState } from '../data/photoState';
import { photoDate, type Box } from '../data/photoText';
import { useUploadProgress } from '../hooks/GalleryData';
import { useGlide } from '../hooks/useGlide';
import { PhotoCheck } from './PhotoCheck';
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
  /** segurar, clicar no círculo ou Ctrl + clique; durante a seleção, qualquer toque */
  onSelect?: (id: string) => void;
  /** null = fora da seleção */
  selected?: boolean | null;
}

/** Miniatura no lugar calculado pela grade. Mudar de lugar ou de tamanho é sempre um deslize. */
export function PhotoTile({ media, entry, online, box, order, onOpen, onSelect, selected = null }: PhotoTileProps) {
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

  const selecting = selected !== null;
  const select = onSelect && (() => onSelect(media.id));
  const open = (e: GestureResponderEvent) => {
    const { ctrlKey, metaKey } = e.nativeEvent as unknown as { ctrlKey?: boolean; metaKey?: boolean };
    if (select && (ctrlKey || metaKey)) return; // já marcada no `onPointerUp`
    if (select && selecting) return select();
    const node = ref.current;
    if (!node) return onOpen(media.id);
    node.measureInWindow((x, y, w, h) => {
      if (w > 0 && h > 0) setFlight(media.id, { x, y, w, h });
      onOpen(media.id);
    });
  };

  const glide = useGlide();
  const zoom = reduceMotion ? null : { transitionProperty: 'transform', transitionDuration: t.motion.expand, transitionTimingFunction: 'ease-out' as const };
  const mark = reduceMotion ? null : { transitionProperty: ['transform', 'opacity', 'borderRadius'], transitionDuration: t.motion.standard, transitionTimingFunction: 'ease-out' as const };
  const showMark = !!select && (selecting || hover);
  return (
    <Animated.View
      entering={order === null || reduceMotion ? undefined : riseIn(t.motion.enterOffset, t.motion.standard, order * t.motion.barStagger)}
      onPointerEnter={(e) => setHover(e.nativeEvent.pointerType === 'mouse')}
      onPointerLeave={() => setHover(false)}
      // Ctrl + clique sai daqui: depois de segurar a foto, o `Pressable` do navegador engole o próximo clique com Ctrl.
      onPointerUp={(e) => {
        const { ctrlKey, metaKey, button } = e.nativeEvent;
        if (button === 0 && (ctrlKey || metaKey)) select?.();
      }}
      style={[s.place, { left: box.x, top: box.y, width: box.w, height: box.h }, glide]}
    >
      <Pressable
        ref={ref}
        accessibilityRole={selecting ? 'checkbox' : 'imagebutton'}
        accessibilityState={selecting ? { checked: selected } : undefined}
        aria-checked={selecting ? selected : undefined}
        accessibilityLabel={[media.caption, `Foto de ${day}, ${time}`, percent ? `enviando, ${percent}` : badge].filter(Boolean).join(', ')}
        onPress={open}
        onLongPress={selecting ? undefined : select}
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        style={s.fill}
      >
        <Animated.View style={[s.fill, press.style]}>
        <Animated.View style={[s.photo, selecting && { transform: [{ scale: selected ? t.pressScale.photoOn : t.pressScale.photoOff }] }, selected && s.photoOn, mark]}>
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
          {select && (
            <Animated.View pointerEvents={showMark && !selecting ? 'auto' : 'none'} style={[s.mark, { opacity: showMark ? t.opacity.full : t.opacity.hidden, transform: [{ scale: showMark ? t.pressScale.rest : t.pressScale.photoMark }] }, mark]}>
              {/* Atalho do mouse; pelo teclado e pelo leitor de tela, "Selecionar fotos" no menu. */}
              <Pressable aria-hidden tabIndex={-1} onPress={select} hitSlop={t.touch.hitSlop}>
                <PhotoCheck checked={!!selected} />
              </Pressable>
            </Animated.View>
          )}
        </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { position: 'absolute' },
  fill: { flex: 1 },
  photo: { flex: 1, borderRadius: t.radius.photo, overflow: 'hidden', backgroundColor: t.colors.track },
  photoOn: { borderRadius: t.radius.photoStage },
  mark: { position: 'absolute', left: t.space[2], top: t.space[2] },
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
