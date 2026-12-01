// Trilho de travar do botão da Glife IA (protótipo "Glife IA Central"): cápsula acima do botão que enche
// conforme o dedo sobe; o arco do cadeado vai fechando e, perto do fim, o cadeado fica cobalto com um halo.
// Ao travar, LockBurst fecha o cadeado, solta faíscas e o leva voando até o canto do botão.
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

/** Cadeado desenhado à mão para o arco poder abrir: `open` 0 (fechado) a 1 (aberto). */
export function LockGlyph({ size, color, open }: { size: number; color: string; open: number }) {
  const t = useTheme();
  const lift = -t.glife.shackleLift * open;
  const turn = t.glife.shackleTurn * open;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <G transform={`translate(0 ${lift}) rotate(${turn} 16 11)`}>
        <Path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </G>
      <Rect x={5} y={11} width={14} height={10} rx={3} />
      <Path d="M12 15.5v1.5" />
    </Svg>
  );
}

function ClimbDot({ index }: { index: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    const [a, b, c, d] = t.easing.standard;
    const half = t.glife.climb / 2;
    v.set(
      withDelay(
        index * t.motion.dotStagger * 3,
        withRepeat(withSequence(withTiming(1, { duration: half, easing: Easing.bezier(a, b, c, d) }), withTiming(0, { duration: half })), -1),
      ),
    );
  }, [v, index, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.opacity.faint + (1 - t.opacity.faint) * v.get(),
    transform: [{ translateY: -t.space[0.5] * v.get() }],
  }));
  return <Animated.View style={[s.dot, style]} />;
}

export interface LockTrackProps {
  /** 0..1 até travar */
  progress: number;
  /** `down`: no topo do web largo o trilho fica abaixo do botão */
  direction?: 'up' | 'down';
}

export function LockTrack({ progress, direction = 'up' }: LockTrackProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const near = progress > t.glife.near;
  const shown = useSharedValue(0);
  const halo = useSharedValue(0);

  useEffect(() => {
    shown.set(reduceMotion ? withTiming(1, { duration: t.motion.reduced }) : withSpring(1, t.spring.emphasis));
  }, [shown, reduceMotion, t]);
  useEffect(() => {
    if (!near || reduceMotion) {
      halo.set(0);
      return;
    }
    halo.set(withRepeat(withTiming(1, { duration: t.glife.halo }), -1));
  }, [near, halo, reduceMotion, t]);

  const down = direction === 'down';
  const enter = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [
      { translateY: (down ? -1 : 1) * t.space[3.5] * (1 - shown.get()) },
      { scaleY: t.opacity.muted + (1 - t.opacity.muted) * shown.get() },
    ],
  }));
  const haloStyle = useAnimatedStyle(() => ({
    opacity: (1 - halo.get()) * t.opacity.disabled,
    transform: [{ scale: 1 + halo.get() * t.opacity.faint }],
  }));
  const fill = Math.min(1, Math.max(0, progress)) * t.glife.trackHeight;

  return (
    <Animated.View style={[s.track, down ? s.originTop : s.originBottom, enter]} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <View style={[s.fill, down ? { top: 0 } : { bottom: 0 }, { height: fill }]} />
      <View style={[s.dots, down ? s.dotsTop : s.dotsBottom, { opacity: Math.max(0, 1 - progress * t.glife.dotsFade) }]}>
        {(down ? [2, 1, 0] : [0, 1, 2]).map((i) => (
          <ClimbDot key={i} index={i} />
        ))}
      </View>
      <View style={[s.knob, down ? s.knobBottom : s.knobTop, near && s.knobNear, { transform: [{ scale: t.glife.knobFrom + progress * t.glife.knobGrow }] }]}>
        {near && <Animated.View style={[s.halo, haloStyle]} />}
        <LockGlyph size={t.icon.small} color={near ? t.colors.onAccent : t.colors.textTertiary} open={1 - progress} />
      </View>
    </Animated.View>
  );
}

export interface LockBurstProps {
  /** centro do cadeado no topo do trilho (coordenadas da janela) */
  from: { x: number; y: number };
  /** centro do selo no canto do botão */
  to: { x: number; y: number };
  onDone: () => void;
}

function Spark({ index, progress }: { index: number; progress: SharedValue<number> }) {
  const s = useStyles();
  const t = useTheme();
  const angle = (index / t.glife.sparks) * Math.PI * 2 - Math.PI / 2;
  const reach = index % 2 ? t.glife.sparkReachFar : t.glife.sparkReach;
  const dim = index % 2 ? t.glife.sparkSmall : t.glife.spark;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - progress.get(),
    transform: [
      { translateX: Math.cos(angle) * reach * progress.get() },
      { translateY: Math.sin(angle) * reach * progress.get() },
      { scale: 1 - progress.get() * t.glife.sparkShrink },
    ],
  }));
  return <Animated.View style={[s.spark, { width: dim, height: dim, marginLeft: -dim / 2, marginTop: -dim / 2 }, style]} />;
}

/** Fecha o cadeado, solta faíscas e voa até o selo do botão. Some sozinho (com "reduzir movimento", nem aparece). */
export function LockBurst({ from, to, onDone }: LockBurstProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const sparks = useSharedValue(0);
  const fly = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      onDone();
      return;
    }
    const [a, b, c, d] = t.easing.enter;
    const [e, f, g, h] = t.easing.standard;
    sparks.set(withTiming(1, { duration: t.glife.burst, easing: Easing.bezier(a, b, c, d) }));
    pop.set(withSequence(withTiming(t.glife.flyPop, { duration: t.glife.fly * t.glife.flyPopAt }), withTiming(t.glife.flyEnd, { duration: t.glife.fly * (1 - t.glife.flyPopAt) })));
    const timer = setTimeout(onDone, t.glife.fly);
    fly.set(withDelay(t.glife.fly * t.glife.flyPopAt, withTiming(1, { duration: t.glife.fly * t.glife.flyMove, easing: Easing.bezier(e, f, g, h) })));
    return () => clearTimeout(timer);
    // uma vez por travamento
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lockStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (to.x - from.x) * fly.get() }, { translateY: (to.y - from.y) * fly.get() }, { scale: pop.get() }],
  }));
  if (reduceMotion) return null;
  const knob = t.glife.trackKnob;
  return (
    <View style={[s.burst, { left: from.x, top: from.y }]} pointerEvents="none">
      {Array.from({ length: t.glife.sparks }, (_, i) => (
        <Spark key={i} index={i} progress={sparks} />
      ))}
      <Animated.View style={[s.flying, { width: knob, height: knob, marginLeft: -knob / 2, marginTop: -knob / 2 }, lockStyle]}>
        <LockGlyph size={t.icon.small} color={t.colors.onAccent} open={0} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    position: 'absolute',
    width: t.glife.trackWidth,
    height: t.glife.trackHeight,
    borderRadius: t.glife.trackWidth / 2,
    overflow: 'hidden',
    backgroundColor: t.colors.card,
    borderWidth: t.hairline,
    borderColor: t.colors.hairline2,
    boxShadow: t.colors.shadow.level1,
  },
  originBottom: { transformOrigin: 'bottom' },
  originTop: { transformOrigin: 'top' },
  fill: {
    position: 'absolute',
    left: 0,
    right: 0,
    backgroundColor: t.colors.tonal,
    borderTopLeftRadius: t.space[2],
    borderTopRightRadius: t.space[2],
  },
  dots: { position: 'absolute', alignSelf: 'center', gap: t.glife.trackDotGap },
  dotsBottom: { bottom: t.glife.trackDotBottom, flexDirection: 'column-reverse' },
  dotsTop: { top: t.glife.trackDotBottom },
  dot: { width: t.glife.trackDot, height: t.glife.trackDot, borderRadius: t.radius.full, backgroundColor: t.colors.textQuaternary },
  knob: {
    position: 'absolute',
    left: t.glife.trackInset,
    width: t.glife.trackKnob,
    height: t.glife.trackKnob,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.level1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  knobTop: { top: t.glife.trackInset },
  knobBottom: { bottom: t.glife.trackInset },
  knobNear: { backgroundColor: t.colors.accent },
  halo: {
    position: 'absolute',
    top: -t.space[0.5],
    left: -t.space[0.5],
    right: -t.space[0.5],
    bottom: -t.space[0.5],
    borderRadius: t.radius.full,
    borderWidth: t.space[0.5],
    borderColor: t.colors.accent,
  },
  burst: { position: 'absolute', width: 0, height: 0 },
  spark: { position: 'absolute', left: 0, top: 0, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  flying: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    boxShadow: t.colors.shadow.fab,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
