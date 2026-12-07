import { Check, Minus, type LucideIcon } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { Icon } from './Icon';
import { useSurface } from './surface';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';
import { usePress } from './usePress';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  /** md 36 px com espaço do check reservado; sm 32 px sem check */
  size?: 'md' | 'sm';
  /** marcado em tinta escura (filtro dentro de cartão); só em sm */
  inverse?: boolean;
  /** ícone antes do texto (categoria, conta); acompanha a cor do texto */
  icon?: LucideIcon;
  /** algarismos tabulares (ex.: "10×") */
  numeric?: boolean;
  /** estado misto (só em md): traço no lugar do check, mesmo tamanho — ex.: tag que só parte da seleção tem */
  mixed?: boolean;
  /** contornado (fundo transparente, borda tonal, texto cobalto): ação de abrir mais opções, ex.: "Outro livro" */
  outline?: boolean;
}

/**
 * Chip em pílula: branco no fundo, cinza dentro de cartões. Marcado = tonal cobalto com check que surge com mola;
 * o espaço do check é sempre reservado, então marcar nunca muda a largura.
 */
export function Chip({ label, selected, onPress, size = 'md', icon, numeric, mixed, inverse, outline }: ChipProps) {
  const s = useStyles();
  const t = useTheme();
  const surface = useSurface();
  const reduceMotion = useReduceMotion();
  const press = usePress(!onPress);
  const showCheck = size === 'md';
  const mark = useSharedValue<number>(selected ? 1 : 0);

  useEffect(() => {
    const target = selected ? 1 : 0;
    mark.set(reduceMotion ? withTiming(target, { duration: t.motion.reduced }) : withSpring(target, t.spring.tap));
  }, [selected, reduceMotion, mark, t]);

  const checkStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, mark.get())),
    transform: [{ scale: reduceMotion ? 1 : 0.4 + 0.6 * mark.get() }],
  }));

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityState={mixed !== undefined ? { checked: selected ? true : mixed ? 'mixed' : false } : { selected: !!selected }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      hitSlop={t.touch.hitSlop}
      style={s.wrapper}
    >
      <Animated.View
        style={[s.chip, surface === 'card' && s.onCard, size === 'sm' && s.small, selected && s.selected, outline && !selected && s.outline, inverse && s.inverse, inverse && selected && s.inverseOn, press.style]}
      >
        {showCheck &&
          (mixed && !selected ? (
            <Animated.View style={s.check}>
              <Icon icon={Minus} size={t.icon.small} color="textSecondary" />
            </Animated.View>
          ) : (
            <Animated.View style={[s.check, checkStyle]}>
              <Icon icon={Check} size={t.icon.small} color="tonalInk" />
            </Animated.View>
          ))}
        {icon && <Icon icon={icon} size={t.icon.small} color={selected ? 'tonalInk' : outline ? 'accent' : 'text'} />}
        <Text variant="chip" tone={!selected ? (outline ? 'accent' : 'primary') : inverse ? 'inverse' : 'tonal'} numeric={numeric} style={inverse && [s.inverseText, selected && s.inverseTextOn]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  wrapper: { alignSelf: 'flex-start' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1.5],
    paddingHorizontal: t.space[3.5],
    minHeight: t.size.chipHeight,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.card,
    alignSelf: 'flex-start',
  },
  onCard: { backgroundColor: t.colors.bg },
  small: { minHeight: t.size.chipSmall, paddingHorizontal: t.space[3] },
  selected: { backgroundColor: t.colors.tonal },
  outline: { backgroundColor: 'transparent', borderWidth: t.size.radioBorder, borderColor: t.colors.tonal },
  inverse: { minHeight: t.size.chipInverse },
  inverseOn: { backgroundColor: t.colors.inverse },
  inverseText: { fontSize: t.type.caption.fontSize },
  inverseTextOn: { fontFamily: t.type.tag.font },
  check: { width: t.icon.small, marginLeft: -t.space[1] },
}));
