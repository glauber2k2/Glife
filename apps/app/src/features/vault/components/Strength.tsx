// Força da senha: três trechos que se enchem e a palavra ao lado.
import type { Strength } from '@glife/domain/vault';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

export const STRENGTH = {
  weak: { label: 'Fraca', tone: 'danger', filled: 1 },
  fair: { label: 'Boa', tone: 'warning', filled: 2 },
  strong: { label: 'Muito forte', tone: 'success', filled: 3 },
} as const;
const PARTS = [0, 1, 2] as const;

/** `level` null: ainda sem senha, trilho vazio. */
export function StrengthMeter({ level }: { level: Strength | null }) {
  const s = useStyles();
  const t = useTheme();
  const info = level && STRENGTH[level];
  return (
    <View style={s.row} accessible accessibilityLabel={info ? `Força: ${info.label}` : 'Força: sem senha'}>
      {PARTS.map((i) => (
        <Part key={i} on={!!info && i < info.filled} delay={i * t.motion.barStagger} color={info ? t.colors[info.tone] : t.colors.track} />
      ))}
      <Text variant="tag" tone={info?.tone} align="right" numberOfLines={1} style={s.label}>
        {info?.label ?? ''}
      </Text>
    </View>
  );
}

function Part({ on, delay, color }: { on: boolean; delay: number; color: string }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const full = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    const to = on ? 1 : 0;
    full.set(reduceMotion ? to : withDelay(delay, withTiming(to, { duration: t.motion.pane, easing: Easing.bezier(...t.easing.standard) })));
  }, [full, on, delay, reduceMotion, t]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: full.get() }] }));
  return (
    <View style={s.part}>
      <Animated.View style={[s.fill, { backgroundColor: color }, fill]} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  part: { flex: 1, height: t.size.strengthTrack, borderRadius: t.radius.full, backgroundColor: t.colors.track, overflow: 'hidden' },
  fill: { flex: 1, borderRadius: t.radius.full, transformOrigin: 'left center' },
  label: { width: t.size.strengthLabel },
}));
