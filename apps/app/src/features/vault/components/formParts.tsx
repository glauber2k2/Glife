// Peças do formulário do cofre: tremor do campo com erro, aviso de uma linha e linha que liga ou abre algo.
import { ChevronDown, type LucideIcon } from 'lucide-react-native';
import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { Button, Icon, Reveal, Text, makeStyles, resolveSpring, shakeSteps, usePress, useReduceMotion, useTheme } from '@/shared/ui';

/** Treme uma vez a cada tentativa com erro. */
export function Shake({ attempt, children }: { /** 0: sem erro */ attempt: number; children: ReactNode }) {
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const x = useSharedValue(0);
  useEffect(() => {
    if (!attempt || reduceMotion) return;
    const duration = t.motion.shake / shakeSteps.length;
    x.set(withSequence(...shakeSteps.map((to) => withTiming(to, { duration }))));
  }, [x, attempt, reduceMotion, t]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Aviso sem caixa, com uma saída ao lado. */
export function Notice({ icon, children, action, onAction }: { icon: LucideIcon; children: string; action: string; onAction: () => void }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <Reveal>
      <View style={s.notice} accessibilityLiveRegion="polite">
        <Icon icon={icon} size={t.icon.block} color="textTertiary" />
        <Text variant="small" tone="secondary" style={s.grow}>
          {children}
        </Text>
        <Button label={action} variant="ghost" size="sm" selfAlign="center" onPress={onAction} />
      </View>
    </Reveal>
  );
}

interface FormRowProps {
  leading: ReactNode;
  label: string;
  onPress: () => void;
  /** liga e desliga */
  checked?: boolean;
  /** abre e fecha o que vem embaixo */
  expanded?: boolean;
  divider?: boolean;
}

export function FormRow({ leading, label, onPress, checked, expanded, divider }: FormRowProps) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const press = usePress();
  const turn = useSharedValue(expanded ? 1 : 0);
  useEffect(() => {
    const spring = resolveSpring('standard', reduceMotion);
    const to = expanded ? 1 : 0;
    turn.set(spring ? withSpring(to, spring) : to);
  }, [turn, expanded, reduceMotion]);
  const chevron = useAnimatedStyle(() => ({ transform: [{ rotate: `${180 * turn.get()}deg` }] }));
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      accessibilityLabel={label}
      accessibilityState={checked === undefined ? { expanded } : { checked }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={divider && s.divider}
    >
      <Animated.View style={[s.row, press.style]}>
        {leading}
        <Text variant="rowTitle" style={s.grow}>
          {label}
        </Text>
        {expanded !== undefined && (
          <Animated.View style={chevron}>
            <Icon icon={ChevronDown} size={t.icon.small} color="textTertiary" />
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  grow: { flex: 1 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], minHeight: t.size.buttonSmall },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.navRow },
  divider: { borderBottomWidth: t.hairline, borderBottomColor: t.colors.hairline2 },
}));
