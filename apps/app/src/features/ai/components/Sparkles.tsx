// Faíscas do protótipo de 04/12/2026: três estrelas de 4 pontas que se abrem do mascote quando a resposta chega
// (ou na saudação), giram e somem. `spots` em px a partir do canto do botão; respeita "reduzir movimento".
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

const STAR = 'M12 2 14 10 22 12 14 14 12 22 10 14 2 12 10 10Z';

export interface SparkSpot {
  left: number;
  top: number;
  dx: number;
  dy: number;
  size: number;
}

function Spark({ spot, index, run }: { spot: SparkSpot; index: number; run: number }) {
  const s = useStyles();
  const t = useTheme();
  const g = t.glife;
  const v = useSharedValue(0);
  useEffect(() => {
    if (!run) return;
    const [a, b, c, d] = t.easing.enter;
    v.set(0);
    v.set(withDelay(index * g.sparkStagger, withTiming(1, { duration: g.sparkTime, easing: Easing.bezier(a, b, c, d) })));
  }, [run, v, index, g, t]);
  const style = useAnimatedStyle(() => {
    const p = v.get();
    const open = g.sparkOpenAt;
    // 0 → 30%: aparece e chega ao ponto; 30% → 100%: segue 1,7× mais longe, encolhe e some
    const k = p < open ? p / open : 1 + ((g.sparkReach - 1) * (p - open)) / (1 - open);
    const opacity = p === 0 ? 0 : p < open ? p / open : 1 - (p - open) / (1 - open);
    const scale = p < open ? p / open : 1 - ((p - open) / (1 - open)) * (1 - g.sparkEnd);
    const rotate = p < open ? g.sparkTurn * (p / open) : g.sparkTurn + (g.sparkSpin - g.sparkTurn) * ((p - open) / (1 - open));
    return { opacity, transform: [{ translateX: spot.dx * k }, { translateY: spot.dy * k }, { scale }, { rotate: `${rotate}deg` }] };
  });
  return (
    <Animated.View style={[s.spark, { left: spot.left, top: spot.top }, style]} pointerEvents="none">
      <Svg width={spot.size} height={spot.size} viewBox="0 0 24 24">
        <Path d={STAR} fill={t.colors.accent} />
      </Svg>
    </Animated.View>
  );
}

/** `run` muda a cada disparo (ex.: contador); 0 não mostra nada. */
export function Sparkles({ spots, run }: { spots: readonly SparkSpot[]; run: number }) {
  const s = useStyles();
  const reduceMotion = useReduceMotion();
  if (reduceMotion || !run) return null;
  return (
    <View style={s.layer} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      {spots.map((spot, i) => (
        <Spark key={i} spot={spot} index={i} run={run} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  spark: { position: 'absolute' },
}));
