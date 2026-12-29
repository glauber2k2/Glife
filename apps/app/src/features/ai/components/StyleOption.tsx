// Cartão de "Jeito de responder": título, descrição, exemplo em itálico e o check cobalto que aparece com mola.
// O anel de 2 px marca o escolhido; o check tem o espaço reservado (a linha não mexe ao marcar).
import { Check } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Icon, Text, makeStyles, usePress, useTheme, usePane } from '@/shared/ui';

export interface StyleOptionProps {
  title: string;
  description: string;
  example?: string;
  selected: boolean;
  onPress: () => void;
}

export function StyleOption({ title, description, example, selected, onPress }: StyleOptionProps) {
  const s = useStyles();
  const { flat } = usePane();
  const t = useTheme();
  const press = usePress();
  const on = useSharedValue(selected ? 1 : 0);
  useEffect(() => {
    on.set(selected ? withSpring(1, t.spring.tap) : withTiming(0, { duration: t.motion.tap }));
  }, [selected, on, t]);
  const check = useAnimatedStyle(() => ({ opacity: on.get(), transform: [{ scale: t.glife.styleCheckFrom + (1 - t.glife.styleCheckFrom) * on.get() }] }));
  return (
    <Pressable
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${title}. ${description}`}
    >
      <Animated.View style={[s.card, flat && s.cardPane, selected && s.selected, press.style]}>
        <View style={s.texts}>
          <Text variant="aiOption">{title}</Text>
          <Text variant="caption" tone="tertiary">
            {description}
          </Text>
          {example ? (
            <Text variant="caption" tone="secondary" style={s.example}>
              {example}
            </Text>
          ) : null}
        </View>
        <Animated.View style={[s.check, check]}>
          <Icon icon={Check} size={t.icon.tiny} color="onAccent" />
        </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.glife.styleCard,
    paddingVertical: t.space[3.5],
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.card,
    borderWidth: t.glife.styleRing,
    borderColor: 'transparent',
  },
  cardPane: { backgroundColor: t.colors.bg },
  selected: { borderColor: t.colors.accent },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  example: { marginTop: t.space[1], fontStyle: 'italic' },
  check: { width: t.space[6], height: t.space[6], borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
}));
