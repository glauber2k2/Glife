import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';

import { makeStyles, useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';

export type MascotMood = 'normal' | 'feliz' | 'pensando' | 'dormindo';

/**
 * O que o mascote está fazendo (a Glife IA): `rest` parado; `peek` respira, pisca e olha para os lados (repouso);
 * `listening` arregala os olhos e olha para cima (`lookUp` 0..1 sobe mais); `thinking` olha para cima e balança;
 * `typing` lê da esquerda para a direita e balança; `happy` sorri com um pulinho.
 */
export type MascotActivity = 'rest' | 'peek' | 'listening' | 'thinking' | 'typing' | 'happy';

export interface MascotProps {
  size?: number;
  /** cor do corpo (padrão cobalto) */
  color?: string;
  /** cor dos olhos (padrão a do cartão) */
  eyes?: string;
  mood?: MascotMood;
  /** flutua devagar (estados vazios) */
  float?: boolean;
  activity?: MascotActivity;
  /** ouvindo: 0..1, quanto o olhar sobe (acompanha o arraste até o cadeado) */
  lookUp?: number;
}

const RX = 2.6;
const RY = 3.6;
/** Deslocamentos dos olhos, em unidades do desenho (48 × 48). */
const PEEK_X = 1.8;
const THINK_X = 1.5;
const THINK_Y = -1.8;
const READ_X = 1.2;
const READ_Y = 0.8;
const LISTEN_Y = -1.6;
const LOOK_UP_Y = -2.2;
const LISTEN_SCALE = 1.18;
const BOB = 2;
const VIEW = 48;

function Eye({ x, y, mood, fill }: { x: number; y: number; mood: MascotMood; fill: string }) {
  if (mood === 'feliz')
    return (
      <Path
        d={`M${x - RX - 0.6} ${y + 1.2} Q${x} ${y - RY - 1.6} ${x + RX + 0.6} ${y + 1.2}`}
        fill="none"
        stroke={fill}
        strokeWidth={2.2}
        strokeLinecap="round"
      />
    );
  if (mood === 'dormindo')
    return (
      <Path d={`M${x - RX - 0.6} ${y} Q${x} ${y + RY} ${x + RX + 0.6} ${y}`} fill="none" stroke={fill} strokeWidth={2.2} strokeLinecap="round" />
    );
  if (mood === 'pensando') return <Ellipse cx={x + 1.3} cy={y - 1.8} rx={RX * 0.85} ry={RY * 0.85} fill={fill} />;
  return <Ellipse cx={x} cy={y} rx={RX} ry={RY} fill={fill} />;
}

/** Mascote (G com olhos): a marca e a cara da IA. Só em estados vazios, conquistas e IA. Pisca a cada 4 s. */
export function Mascot({ size, color, eyes, mood = 'normal', float, activity = 'rest', lookUp = 0 }: MascotProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const body = color ?? t.colors.accent;
  const eyeFill = eyes ?? t.colors.card;
  const dim = size ?? t.size.mascot;
  const unit = dim / VIEW;
  const blink = useSharedValue(1);
  const lift = useSharedValue(0);
  const eyeX = useSharedValue(0);
  const eyeY = useSharedValue(0);
  const eyeScale = useSharedValue(1);
  const bob = useSharedValue(0);
  const bodyScale = useSharedValue(1);
  const hop = useSharedValue(0);
  const effectiveMood: MascotMood = activity === 'happy' ? 'feliz' : mood;

  useEffect(() => {
    if (reduceMotion) {
      blink.set(1);
      lift.set(0);
      return;
    }
    if (effectiveMood === 'normal') {
      blink.set(
        withRepeat(
          withSequence(withDelay(t.motion.blink, withTiming(0.1, { duration: t.motion.press })), withTiming(1, { duration: t.motion.press })),
          -1,
        ),
      );
    } else {
      cancelAnimation(blink);
      blink.set(1);
    }
    if (float) {
      const [a, b, c, d] = t.easing.loop;
      lift.set(withRepeat(withTiming(1, { duration: t.motion.float, easing: Easing.bezier(a, b, c, d) }), -1, true));
    }
  }, [reduceMotion, effectiveMood, float, blink, lift, t]);

  useEffect(() => {
    [eyeX, eyeY, eyeScale, bob, bodyScale, hop].forEach(cancelAnimation);
    const [a, b, c, d] = t.easing.loop;
    const loop = Easing.bezier(a, b, c, d);
    const move = { duration: t.motion.standard, easing: loop };
    eyeScale.set(activity === 'listening' ? withSpring(LISTEN_SCALE, t.spring.tap) : withTiming(1, move));
    eyeY.set(
      withTiming(
        activity === 'listening' ? LISTEN_Y : activity === 'thinking' ? THINK_Y : activity === 'typing' ? READ_Y : 0,
        move,
      ),
    );
    hop.set(0);
    if (reduceMotion || activity === 'rest' || activity === 'listening') {
      eyeX.set(withTiming(0, move));
      bob.set(withTiming(0, move));
      bodyScale.set(withTiming(1, move));
      return;
    }
    if (activity === 'happy') {
      eyeX.set(withTiming(0, move));
      bob.set(withTiming(0, move));
      const [sa, sb, sc, sd] = t.easing.spring;
      const ease = Easing.bezier(sa, sb, sc, sd);
      hop.set(withSequence(withTiming(1, { duration: t.glife.hop * 0.4, easing: ease }), withTiming(0, { duration: t.glife.hop * 0.6, easing: ease })));
      bodyScale.set(
        withSequence(
          withTiming(t.glife.hopScale, { duration: t.glife.hop * 0.4, easing: ease }),
          withTiming(1, { duration: t.glife.hop * 0.6, easing: ease }),
        ),
      );
      return;
    }
    if (activity === 'peek') {
      // respira devagar e olha para os lados uma vez a cada 7 s
      const wait = t.glife.peek - 3 * t.motion.standard - 2 * t.motion.expand;
      eyeX.set(
        withRepeat(
          withSequence(
            withDelay(wait, withTiming(-PEEK_X, move)),
            withDelay(t.motion.expand, withTiming(PEEK_X, move)),
            withDelay(t.motion.expand, withTiming(0, move)),
          ),
          -1,
        ),
      );
      bob.set(0);
      bodyScale.set(withRepeat(withTiming(t.glife.breatheScale, { duration: t.glife.breathe / 2, easing: loop }), -1, true));
      return;
    }
    bodyScale.set(withTiming(1, move));
    if (activity === 'thinking') {
      eyeX.set(THINK_X);
      eyeX.set(withRepeat(withTiming(-THINK_X, { duration: t.glife.think, easing: loop }), -1, true));
      bob.set(withRepeat(withTiming(1, { duration: t.glife.bob, easing: loop }), -1, true));
      return;
    }
    // escrevendo: lê da esquerda para a direita e balança
    eyeX.set(-READ_X);
    eyeX.set(withRepeat(withTiming(READ_X, { duration: t.glife.read, easing: loop }), -1, true));
    bob.set(withRepeat(withTiming(1, { duration: t.glife.bob, easing: loop }), -1, true));
  }, [activity, reduceMotion, eyeX, eyeY, eyeScale, bob, bodyScale, hop, t]);

  const lookY = activity === 'listening' ? LOOK_UP_Y * Math.min(1, Math.max(0, lookUp)) : 0;
  const eyesStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: eyeX.get() * unit },
      { translateY: (eyeY.get() + lookY) * unit },
      { scaleX: eyeScale.get() },
      { scaleY: blink.get() * eyeScale.get() },
    ],
  }));
  const floatStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -t.space[1] * lift.get() - BOB * unit * bob.get() - t.glife.hopLift * unit * hop.get() },
      { scale: bodyScale.get() },
    ],
  }));

  return (
    <Animated.View style={[{ width: dim, height: dim }, floatStyle]} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={dim} height={dim} viewBox="0 0 48 48">
        <Path d="M24 24 V8 A16 16 0 1 0 40 24 Z" fill={body} stroke={body} strokeWidth={3} strokeLinejoin="round" />
        <Rect x={24} y={18} width={13} height={7} rx={2.5} fill={body} />
      </Svg>
      <View style={s.layer} pointerEvents="none">
        <Animated.View style={[{ width: dim, height: dim }, eyesStyle]}>
          <Svg width={dim} height={dim} viewBox="0 0 48 48">
            <Eye x={16.5} y={28} mood={effectiveMood} fill={eyeFill} />
            <Eye x={26.5} y={28} mood={effectiveMood} fill={eyeFill} />
          </Svg>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', top: t.space[0], left: t.space[0] },
}));
