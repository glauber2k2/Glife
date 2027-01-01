// Linha recém-guardada: diz onde está, para a lista rolar até ela, e acende uma vez.
import { useEffect, useRef, type ReactNode } from 'react';
import { View, type ViewInstance } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

interface FreshRowProps {
  on: boolean;
  /** posição na janela, depois de desenhada */
  onPlace: (y: number, height: number) => void;
  onEnd: () => void;
  children: ReactNode;
}

export function FreshRow({ on, onPlace, onEnd, children }: FreshRowProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const row = useRef<ViewInstance>(null);
  const light = useSharedValue(0);
  const calls = useRef({ onPlace, onEnd });
  useEffect(() => {
    calls.current = { onPlace, onEnd };
  });
  useEffect(() => {
    if (!on) return;
    const { flash, expand } = t.motion;
    const easing = Easing.bezier(...t.easing.standard);
    // Espera a volta para a lista terminar: antes disso a posição ainda é a da tela em movimento.
    const place = setTimeout(() => row.current?.measureInWindow((_x, y, _w, height) => calls.current.onPlace(y, height)), expand);
    const glow = setTimeout(() => light.set(withSequence(withTiming(t.opacity.flash, { duration: reduceMotion ? 0 : flash / 4, easing }), withTiming(0, { duration: reduceMotion ? 0 : (flash * 3) / 4, easing }))), expand);
    const end = setTimeout(() => calls.current.onEnd(), expand + flash);
    return () => [place, glow, end].forEach(clearTimeout);
  }, [on, light, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ opacity: light.get() }));
  return (
    <View ref={row} collapsable={false}>
      {children}
      {on && <Animated.View pointerEvents="none" style={[s.glow, style]} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  glow: { position: 'absolute', top: t.space[0], bottom: t.space[0], left: -t.space[2], right: -t.space[2], borderRadius: t.pane.rowRadius, backgroundColor: t.colors.accent },
}));
