// Menu do "…" das telas da Bíblia (Padrões do módulo, protótipo de 06/12/2026): cartão de 248 abaixo do cabeçalho, à
// direita, itens de 48 com ícone; o item destrutivo vai por último, separado por uma linha e em vermelho. Toque fora
// fecha.
import type { LucideIcon } from 'lucide-react-native';
import { Modal, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, Text, makeStyles, useReduceMotion, useTheme } from '@/shared/ui';

export interface PopMenuItem {
  label: string;
  icon: LucideIcon;
  onPress(): void;
  danger?: boolean;
}

export function PopMenu({ visible, items, onClose }: { visible: boolean; items: readonly PopMenuItem[]; onClose(): void }) {
  const s = useStyles();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Fechar menu" />
      {visible && (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(t.motion.tap)}
          exiting={reduceMotion ? undefined : FadeOut.duration(t.motion.tap)}
          style={[s.menu, { top: insets.top + t.space[2] + t.layout.headerHeight + t.space[2.5] }]}
          accessibilityRole="menu"
          accessibilityLabel="Opções"
        >
          {items.map((m) => (
            <View key={m.label}>
              {m.danger && <View style={s.sep} />}
              <Pressable
                accessibilityRole="menuitem"
                onPress={() => {
                  onClose();
                  m.onPress();
                }}
                style={({ pressed }) => [s.item, pressed && s.pressed]}
              >
                <Icon icon={m.icon} color={m.danger ? 'danger' : 'textTertiary'} />
                <Text variant="item" style={[s.label, m.danger && s.danger]}>
                  {m.label}
                </Text>
              </Pressable>
            </View>
          ))}
        </Animated.View>
      )}
    </Modal>
  );
}

const useStyles = makeStyles((t) => ({
  backdrop: { position: 'absolute', top: t.space[0], left: t.space[0], right: t.space[0], bottom: t.space[0] },
  menu: {
    position: 'absolute',
    right: t.layout.gutter,
    width: t.size.popMenu,
    padding: t.space[1.5],
    borderRadius: t.radius.tile,
    backgroundColor: t.colors.card,
    boxShadow: t.colors.shadow.level2,
  },
  item: { height: t.size.menuItem, borderRadius: t.radius.segmentTrack, paddingHorizontal: t.space[3], flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  pressed: { backgroundColor: t.colors.soft },
  label: { flex: 1, fontFamily: t.type.body.font },
  danger: { color: t.colors.danger },
  sep: { height: t.hairline, backgroundColor: t.colors.hairline, marginVertical: t.space[1.5], marginHorizontal: t.space[2.5] },
}));
