// Barra flutuante da seleção múltipla (notas e fotos): fica no lugar da barra de abas, com a mesma sombra de navegação.
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from './Icon';
import { Text } from './Text';
import { makeStyles, useTheme } from './theme';
import { useReduceMotion } from './theme/ThemeProvider';
import { useToastClearance } from './toastClearance';
import { usePress } from './usePress';

export interface SelectionBarAction {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  destructive?: boolean;
}

export function SelectionBar({ actions, disabled }: { actions: SelectionBarAction[]; /** nada marcado */ disabled: boolean }) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  useToastClearance(t.layout.tabBarBottom + insets.bottom + t.size.tabBar);
  return (
    <Animated.View
      pointerEvents="box-none"
      entering={reduceMotion ? undefined : FadeIn.duration(t.motion.standard)}
      exiting={reduceMotion ? undefined : FadeOut.duration(t.motion.tap)}
      style={[s.host, { bottom: t.layout.tabBarBottom + insets.bottom }]}
    >
      <View style={s.bar} accessibilityRole="toolbar">
        {actions.map((a, i) => (
          <BarButton key={i} {...a} disabled={disabled} />
        ))}
      </View>
    </Animated.View>
  );
}

function BarButton({ label, icon, disabled, destructive, onPress }: SelectionBarAction & { disabled: boolean }) {
  const s = useStyles();
  const press = usePress(disabled);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={s.slot}
    >
      <Animated.View style={[s.button, disabled && s.disabled, press.style]}>
        <Icon icon={icon} color={destructive ? 'danger' : 'textSecondary'} />
        <Text variant="tab" tone={destructive ? 'danger' : 'secondary'} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: t.layout.tabBarInset, right: t.layout.tabBarInset, alignItems: 'center' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: t.layout.sheetMaxWidth,
    height: t.size.tabBar,
    paddingHorizontal: t.space[1],
    borderRadius: t.radius.dialog,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.nav,
  },
  slot: { flex: 1, height: t.size.tabBar, alignItems: 'center', justifyContent: 'center' },
  button: { alignItems: 'center', gap: t.space[0.5] + t.hairline },
  disabled: { opacity: t.opacity.disabled },
}));
