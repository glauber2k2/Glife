import type { MediaItem } from '@glife/domain/gallery';
import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';

import { Icon, makeStyles, useFrame, usePress, useReduceMotion, useTheme } from '@/shared/ui';

import { takeFlight } from '../data/flight';
import { flightFrom, photoDate, stageBox, type Box } from '../data/photoText';
import { PhotoImage } from './PhotoImage';

export interface PhotoStageProps {
  media: MediaItem;
  /** lugar na lista: diz de que lado a próxima entra */
  index: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onStep: (step: -1 | 1) => void;
  /** toque na foto: ver inteira */
  onPress: () => void;
}

/** A foto inteira. Na abertura cresce da miniatura tocada; arrastar para o lado passa para a vizinha. */
export function PhotoStage({ media, index, hasPrevious, hasNext, onStep, onPress }: PhotoStageProps) {
  const s = useStyles();
  const t = useTheme();
  const { wide } = useFrame();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [area, setArea] = useState<{ width: number; height: number } | null>(null);
  const [from, setFrom] = useState(() => takeFlight(media.id));
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const [shown, setShown] = useState({ media, index, side: 0 });
  const [leaving, setLeaving] = useState<MediaItem | null>(null);
  if (shown.media.id !== media.id) {
    // Trocou de foto com a tela aberta: a nova entra pelo lado, não pela miniatura, e a antiga sai pelo outro.
    setLeaving(shown.media);
    setShown({ media, index, side: index < shown.index ? -1 : 1 });
    setFrom(null);
  }
  useEffect(() => {
    if (!leaving) return;
    const id = setTimeout(() => setLeaving(null), t.motion.gentle);
    return () => clearTimeout(id);
  }, [leaving, t]);
  const drag = useSharedValue(0);
  /** arrastando ou acabou de soltar: no navegador, soltar o dedo também conta como clique */
  const dragged = useRef(false);

  const go = (to: -1 | 1) => {
    if (to === 1 ? !hasNext : !hasPrevious) return;
    onStep(to);
  };
  const latest = useRef(go);
  useEffect(() => {
    latest.current = go;
  });
  const swipe = t.size.photoSwipe;
  const spring = t.spring.tap;
  const settle = t.motion.tap;
  const pan = useMemo(
    () => {
      const rest = () => {
        drag.set(withSpring(0, spring));
        setTimeout(() => (dragged.current = false), settle);
      };
      // eslint-disable-next-line react-hooks/refs -- o gesto lê a ação mais recente quando o dedo solta
      return PanResponder.create({
        onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_e, g) => {
          dragged.current = true;
          drag.set(g.dx);
        },
        onPanResponderRelease: (_e, g) => {
          if (Math.abs(g.dx) > swipe) latest.current(g.dx < 0 ? 1 : -1);
          rest();
        },
        onPanResponderTerminate: rest,
      });
    },
    [drag, swipe, spring, settle],
  );

  const waiting = from !== null && origin === null;
  return (
    <View
      ref={ref}
      style={s.stage}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setArea({ width, height });
        if (from && !origin) ref.current?.measureInWindow((x, y) => setOrigin({ x, y }));
      }}
      {...pan.panHandlers}
    >
      {wide && (
        <View style={s.backdrop} pointerEvents="none">
          <View style={s.blur}>
            <PhotoImage key={media.id} media={media} variant="thumb" blur={t.size.photoBlur} quiet />
          </View>
        </View>
      )}
      {area &&
        !waiting &&
        [leaving, media].map(
          (m) =>
            m && (
              <OpenPhoto
                key={m.id}
                media={m}
                box={stageBox(area, m.width / m.height)}
                side={shown.side}
                leaving={m.id !== media.id}
                onPress={() => !dragged.current && onPress()}
                drag={drag}
                from={from && origin ? { ...from, x: from.x - origin.x, y: from.y - origin.y } : null}
              />
            ),
        )}
      {wide && hasPrevious && <StepButton icon={ChevronLeft} label="Foto anterior" side="left" onPress={() => go(-1)} />}
      {wide && hasNext && <StepButton icon={ChevronRight} label="Próxima foto" side="right" onPress={() => go(1)} />}
    </View>
  );
}

interface OpenPhotoProps {
  media: MediaItem;
  box: Box;
  /** de que lado vem a que entra: 1 direita, -1 esquerda, 0 sem deslizar */
  side: number;
  leaving: boolean;
  onPress: () => void;
  drag: SharedValue<number>;
  from: Box | null;
}

function OpenPhoto({ media, box, side, leaving, onPress, drag, from }: OpenPhotoProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [start] = useState(() => (from ? flightFrom(from, box) : { dx: side * t.size.photoSlide, dy: 0, sx: 1, sy: 1 }));
  const fades = from === null;
  const arrived = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = fades ? t.easing.enter : t.easing.standard;
    arrived.set(withTiming(1, { duration: fades ? t.motion.emphasis : t.motion.expand, easing: Easing.bezier(a, b, c, d) }));
  }, [arrived, fades, reduceMotion, t]);
  const left = useSharedValue(0);
  useEffect(() => {
    left.set(leaving ? withTiming(1, { duration: reduceMotion ? 0 : t.motion.standard }) : 0);
  }, [left, leaving, reduceMotion, t]);
  const { dx, dy, sx, sy } = start;
  const out = -side * t.size.photoSlide;
  const style = useAnimatedStyle(() => {
    const away = 1 - arrived.get();
    return {
      opacity: (fades ? arrived.get() : 1) * (1 - left.get()),
      transform: [{ translateX: dx * away + out * left.get() + drag.get() }, { translateY: dy * away }, { scaleX: 1 + (sx - 1) * away }, { scaleY: 1 + (sy - 1) * away }],
    };
  });
  const { day, time } = photoDate(media.taken_at);
  return (
    <Animated.View
      aria-hidden={leaving}
      style={[s.photo, { left: box.x, top: box.y, width: box.w, height: box.h }, style]}
    >
      {/* A miniatura aparece na hora; a inteira entra por cima quando estiver pronta. */}
      <PhotoImage media={media} variant="thumb" />
      <View style={StyleSheet.absoluteFill}>
        <PhotoImage media={media} variant="photo" quiet />
      </View>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel={[media.caption, `Foto de ${day}, ${time}`, 'ver inteira'].filter(Boolean).join(', ')} onPress={onPress} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

function StepButton({ icon, label, side, onPress }: { icon: LucideIcon; label: string; side: 'left' | 'right'; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <View style={[s.nav, side === 'left' ? s.navLeft : s.navRight]} pointerEvents="box-none">
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} hitSlop={t.touch.hitSlop}>
        {({ hovered }: { hovered?: boolean }) => (
          <Animated.View style={[s.navButton, hovered && s.navHover, press.style]}>
            <Icon icon={icon} rawColor={t.colors.onPhoto} />
          </Animated.View>
        )}
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stage: { flexGrow: 1, flexShrink: 1, flexBasis: t.size.photoStageMin, minHeight: t.size.photoStageMin },
  backdrop: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0], borderRadius: t.radius.photoStage, overflow: 'hidden', backgroundColor: t.colors.track },
  /** passa da borda: o desfoque clareia nas pontas */
  blur: { position: 'absolute', top: -2 * t.size.photoBlur, left: -2 * t.size.photoBlur, right: -2 * t.size.photoBlur, bottom: -2 * t.size.photoBlur, opacity: t.opacity.pressed },
  photo: { position: 'absolute', borderRadius: t.radius.photoStage, overflow: 'hidden', backgroundColor: t.colors.track },
  nav: { position: 'absolute', top: t.space[0], bottom: t.space[0], justifyContent: 'center' },
  navLeft: { left: t.space[3.5] },
  navRight: { right: t.space[3.5] },
  navButton: { width: t.size.iconButton, height: t.size.iconButton, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.photoButton },
  navHover: { backgroundColor: t.colors.photoVeil },
}));
