// Folha de ações de uma linha (protótipo v2, `sh.is.list`): título, apoio e itens de 56 com ícone de 22; o destrutivo
// vem em vermelho. É o "…" de uma linha; o "…" do cabeçalho é sempre o OverflowMenu.
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, Sheet, Text, makeStyles, usePress, useTheme } from '@/shared/ui';

export interface SheetAction {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  destructive?: boolean;
}

export function ActionSheetList({
  visible,
  title,
  subtitle,
  actions,
  onClose,
}: {
  visible: boolean;
  title: string;
  subtitle?: string;
  actions: readonly SheetAction[];
  onClose: () => void;
}) {
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <View>
        {actions.map((a, i) => (
          <View key={a.label}>
            {i > 0 && <View style={s.divider} />}
            <ActionItem action={a} />
          </View>
        ))}
      </View>
    </Sheet>
  );
}

function ActionItem({ action }: { action: SheetAction }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  return (
    <Pressable accessibilityRole="button" onPress={action.onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.item, press.style]}>
        <Icon icon={action.icon} size={t.icon.size + t.space[0.5]} color={action.destructive ? 'danger' : 'text'} />
        <Text variant="body" tone={action.destructive ? 'danger' : 'primary'} style={s.label}>
          {action.label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  divider: { height: t.hairline, backgroundColor: t.colors.hairline, marginLeft: t.space[12], marginRight: t.space[4] },
  item: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5], minHeight: t.size.navRow, paddingVertical: t.space[2], paddingHorizontal: t.space[1] },
  label: { flex: 1 },
}));
