// "Mais na Bíblia" (protótipo Bíblia, 06/12/2026): três atalhos lado a lado (Planos, Marcações, Traduções), cada um
// com o bloco de ícone na cor do assunto, o nome e uma linha de apoio.
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Icon, SectionHeader, Text, makeStyles, moduleColors, usePress, useTheme } from '@/shared/ui';

export interface Shortcut {
  title: string;
  meta: string;
  icon: LucideIcon;
  hue: number;
  onPress(): void;
}

function ShortcutTile({ item }: { item: Shortcut }) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const c = moduleColors(item.hue, t.scheme);
  return (
    <Pressable style={s.wrap} onPress={item.onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} accessibilityRole="button" accessibilityLabel={`${item.title}, ${item.meta}`}>
      <Animated.View style={[s.tile, press.style]}>
        <View style={[s.block, { backgroundColor: c.soft }]}>
          <Icon icon={item.icon} size={t.icon.blockSmall + t.hairline} rawColor={c.strong} />
        </View>
        <View style={s.texts}>
          <Text variant="shortcutTitle" numberOfLines={1}>
            {item.title}
          </Text>
          <Text variant="note" tone="tertiary" numberOfLines={1}>
            {item.meta}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

export function MoreShortcuts({ items }: { items: readonly Shortcut[] }) {
  const s = useStyles();
  return (
    <View style={s.section}>
      <SectionHeader title="Mais na Bíblia" />
      <View style={s.grid}>
        {items.map((item) => (
          <ShortcutTile key={item.title} item={item} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space[3] },
  grid: { flexDirection: 'row', gap: t.space[2] },
  wrap: { flex: 1, minWidth: t.space[0] },
  tile: { backgroundColor: t.colors.card, borderRadius: t.radius.tile, paddingVertical: t.space[3.5], paddingHorizontal: t.space[3], gap: t.space[2.5] },
  block: { width: t.size.iconButtonSmall, height: t.size.iconButtonSmall, borderRadius: t.radius.heroIcon, alignItems: 'center', justifyContent: 'center' },
  texts: { gap: t.hairline },
}));
