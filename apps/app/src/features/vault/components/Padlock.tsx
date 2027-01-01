// Cadeado do cofre: a alça abre conforme a senha é fraca e bate ao fechar.
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

/** Desenho numa caixa de 200 × 240; a alça gira em torno do pé direito (148, 112). */
const BOX = '0 0 200 240';
const RATIO = 240 / 200;
const LIFT = 30 / 240;
const TILT = 14;
const HINGE = '74% 46.7%';
const DIP = 0.97;

interface PadlockProps {
  /** largura */
  size: number;
  /** 0 fechado a 1 aberto */
  open: number;
  /** espera antes de mexer a alça (ms) */
  delay?: number;
  /** começa aberto e vai até `open` */
  closing?: boolean;
}

export function Padlock({ size, open, delay = 0, closing }: PadlockProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const gap = useSharedValue(closing && !reduceMotion ? 1 : open);
  const dip = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) {
      gap.set(open);
      return;
    }
    gap.set(withDelay(delay, withSpring(open, t.spring.emphasis)));
    if (open === 0) dip.set(withDelay(delay + t.motion.tap, withSequence(withTiming(DIP, { duration: t.motion.press }), withSpring(1, t.spring.tap))));
  }, [open, delay, reduceMotion, gap, dip, t]);
  const height = size * RATIO;
  const lift = height * LIFT;
  const shackle = useAnimatedStyle(() => ({ transform: [{ translateY: -lift * gap.get() }, { rotate: `${-TILT * gap.get()}deg` }] }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: dip.get() }] }));
  return (
    <Animated.View style={[{ width: size, height }, body]} aria-hidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={[s.layer, s.hinge, shackle]}>
        <Svg width={size} height={height} viewBox={BOX} fill="none">
          <Path d="M52 112V76a48 48 0 0 1 96 0v36" stroke={t.colors.onAccent} strokeWidth={20} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <View style={s.layer}>
        <Svg width={size} height={height} viewBox={BOX}>
          <Rect x={16} y={104} width={168} height={130} rx={34} fill={t.colors.onAccent} />
          <Circle cx={100} cy={158} r={16} fill={t.colors.accent} />
          <Path d="M93 164h14v29a7 7 0 0 1-14 0Z" fill={t.colors.accent} />
        </Svg>
      </View>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  layer: { position: 'absolute', left: t.space[0], top: t.space[0] },
  hinge: { transformOrigin: HINGE },
}));
