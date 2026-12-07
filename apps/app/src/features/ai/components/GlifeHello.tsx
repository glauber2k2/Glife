// Saudação do mascote acima do botão (protótipo de 04/12/2026): "Oi! Toque para conversar ou segure para falar
// comigo." aparece aos 0,9 s e some aos 5,4 s, uma vez por abertura do app e só no Início.
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

export const HELLO_TEXT = 'Oi! Toque para conversar ou segure para falar comigo.';

export function GlifeHello({ width }: { width: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(reduceMotion ? withTiming(1, { duration: t.motion.reduced }) : withSpring(1, t.spring.tap));
  }, [shown, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, shown.get()),
    transform: [{ translateY: t.space[2.5] * (1 - shown.get()) }, { scale: t.glife.knobFrom + (1 - t.glife.knobFrom) * shown.get() }],
  }));
  return (
    <View style={[s.wrap, { width }]} pointerEvents="none">
      <Animated.View style={[s.bubble, style]} accessibilityRole="text" accessibilityLiveRegion="polite">
        <Text variant="aiHello" align="center">
          {HELLO_TEXT}
        </Text>
        <View style={s.tail} />
      </Animated.View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { alignItems: 'center' },
  bubble: {
    maxWidth: t.glife.helloMaxWidth,
    paddingVertical: t.space[2.5],
    paddingHorizontal: t.space[4],
    borderRadius: t.glife.helloRadius,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.level3,
    transformOrigin: 'bottom',
  },
  tail: {
    position: 'absolute',
    left: '50%',
    bottom: -t.space[1.5],
    width: t.space[3.5],
    height: t.space[3.5],
    marginLeft: -t.space[3.5] / 2,
    borderRadius: t.radius.bubbleTail / 2,
    backgroundColor: t.colors.card,
    transform: [{ rotate: '45deg' }],
  },
}));
