// Rosca de alocação: uma fatia por grupo com espaço entre elas. Tocar numa fatia esmaece as
// outras; tocar de novo desmarca. O centro mostra o que a tela mandar (total ou o grupo escolhido).
import { useEffect, type ReactNode } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

import { donutArcs, nextSelection } from './investGeometry';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface DonutSlice {
  key: string;
  value: number;
  color: string;
  label: string;
}

export function Donut({
  slices,
  selected,
  onSelect,
  center,
  accessibilityLabel,
}: {
  slices: readonly DonutSlice[];
  selected: string | null;
  onSelect?: (key: string | null) => void;
  center: ReactNode;
  accessibilityLabel: string;
}) {
  const s = useStyles();
  const t = useTheme();
  const size = t.size.donut;
  const r = (size - t.size.donutStroke) / 2;
  const c = 2 * Math.PI * r;
  const arcs = donutArcs(slices, c, t.size.donutGap);
  return (
    <View style={[s.box, { width: size, height: size }]} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel}>
      <Svg width={size} height={size}>
        {arcs.map((a) => {
          const slice = slices.find((x) => x.key === a.key)!;
          return (
            <Arc
              key={a.key}
              cx={size / 2}
              r={r}
              color={slice.color}
              length={a.length}
              circumference={c}
              offset={a.offset}
              dim={selected !== null && selected !== a.key}
              onPress={onSelect ? () => onSelect(nextSelection(selected, a.key)) : undefined}
            />
          );
        })}
      </Svg>
      <Cover c={c} cx={size / 2} r={r} size={size} />
      <View style={s.center} pointerEvents="none">
        {center}
      </View>
    </View>
  );
}

function Arc(p: { cx: number; r: number; color: string; length: number; circumference: number; offset: number; dim: boolean; onPress?: () => void }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.set(withTiming(p.dim ? t.opacity.faint : t.opacity.full, { duration: reduceMotion ? t.motion.reduced : t.motion.standard }));
  }, [p.dim, opacity, reduceMotion, t]);
  const props = useAnimatedProps(() => ({
    strokeOpacity: opacity.get(),
  }));
  return (
    <AnimatedCircle
      cx={p.cx}
      cy={p.cx}
      r={p.r}
      fill="none"
      stroke={p.color}
      strokeWidth={t.size.donutStroke}
      strokeDasharray={`${p.length} ${p.circumference}`}
      strokeDashoffset={p.offset}
      rotation={-90}
      origin={`${p.cx}, ${p.cx}`}
      animatedProps={props}
      onPress={p.onPress}
    />
  );
}

/** Cobertura da cor do cartão que se recolhe em volta, a partir do topo, e revela a rosca. */
function Cover({ c, cx, r, size }: { c: number; cx: number; r: number; size: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const open = useSharedValue(reduceMotion ? 1 : 0);
  useEffect(() => {
    const [x1, y1, x2, y2] = t.easing.standard;
    open.set(reduceMotion ? 1 : withTiming(1, { duration: t.motion.sweep, easing: Easing.bezier(x1, y1, x2, y2) }));
  }, [open, reduceMotion, t]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: -c * open.get(), strokeOpacity: open.get() === 1 ? 0 : 1 }));
  return (
    <View style={s.center} pointerEvents="none">
      <Svg width={size} height={size}>
        <AnimatedCircle cx={cx} cy={cx} r={r} fill="none" stroke={t.colors.card} strokeWidth={t.size.donutStroke + t.space[1]} strokeDasharray={`${c} ${c}`} rotation={-90} origin={`${cx}, ${cx}`} animatedProps={props} />
      </Svg>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  box: { position: 'relative', flexShrink: 0 },
  center: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
}));
