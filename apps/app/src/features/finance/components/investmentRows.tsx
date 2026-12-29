// Peças das telas de Investimentos (protótipo "Glife Investimentos"):
// linha de ativo encerrado, "Encerrados" que abre e fecha e os nomes dos movimentos.
import { type MovementKind } from '@glife/domain/finance';
import { ChevronDown, TrendingUp } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon, ModuleIcon, Text, makeStyles, resolveSpring, useInListGroup, useReduceMotion, useTheme, type TextTone, usePane } from '@/shared/ui';

export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  contribution: 'Aporte',
  withdrawal: 'Resgate',
  income: 'Rendimento',
  quote: 'Cotação',
};

/** Cor do resultado: ganho, perda ou neutro. */
export const resultTone = (cents: number): TextTone => (cents > 0 ? 'success' : cents < 0 ? 'danger' : 'tertiary');

// ---------- Lista ----------

export function AssetRow(p: {
  name: string;
  sub: string;
  value: string;
  pct: string;
  pctTone: TextTone;
  closed?: boolean;
  onPress: () => void;
}) {
  const s = useStyles();
  const inGroup = useInListGroup();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.name}, ${p.value}, ${p.pct}`}
      onPress={p.onPress}
      style={({ pressed }) => [s.row, !inGroup && s.rowDivider, pressed && s.pressed]}
    >
      <ModuleIcon icon={TrendingUp} module="investments" tone={p.closed ? 'neutral' : 'module'} />
      <View style={s.grow}>
        <Text variant="item" tone={p.closed ? 'secondary' : 'primary'}>
          {p.name}
        </Text>
        {p.sub ? (
          <Text variant="caption" tone="tertiary">
            {p.sub}
          </Text>
        ) : null}
      </View>
      <View style={s.right}>
        <Text variant="amount" tone={p.closed ? 'tertiary' : 'primary'} numeric>
          {p.value}
        </Text>
        <Text variant="caption" tone={p.pctTone} numeric>
          {p.pct}
        </Text>
      </View>
    </Pressable>
  );
}

/** "Encerrados" com a contagem; a seta gira 180° ao abrir. */
export function ClosedToggle({ count, open, onPress }: { count: number; open: boolean; onPress: () => void }) {
  const s = useStyles();
  const { flat } = usePane();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const spring = resolveSpring('standard', reduceMotion);
  const k = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    k.set(spring ? withSpring(open ? 1 : 0, spring) : open ? 1 : 0);
  }, [open, spring, k]);
  const rotate = useAnimatedStyle(() => ({ transform: [{ rotate: `${k.get() * 180}deg` }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onPress}
      style={({ pressed }) => [s.closedRow, flat && s.closedPane, pressed && s.pressed]}
    >
      <Text tone="secondary" style={[s.grow, s.medium]}>
        Encerrados
      </Text>
      <Text variant="caption" tone="tertiary" numeric>
        {String(count)}
      </Text>
      <Animated.View style={rotate}>
        <Icon icon={ChevronDown} size={t.icon.small + t.space[0.5]} color="textSecondary" />
      </Animated.View>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  grow: { flex: 1, minWidth: 0, gap: t.space[1] },
  medium: { fontFamily: t.type.chip.font },
  pressed: { opacity: t.opacity.pressed },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.listRow,
    paddingVertical: t.space[3],
  },
  rowDivider: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  right: { flexShrink: 0, alignItems: 'flex-end', gap: t.space[1] },
  closedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2] + t.space[0.5],
    minHeight: t.size.listRow,
    paddingVertical: t.space[2],
    paddingHorizontal: t.space[4],
    borderRadius: t.radius.card,
    backgroundColor: t.colors.card,
  },
  closedPane: { backgroundColor: 'transparent', paddingHorizontal: t.space[0], borderRadius: t.space[0] },
}));
