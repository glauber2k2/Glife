// Linha de orçamento (protótipo v2, `budRows`): ícone 32, nome, "R$ gasto de R$ limite", barra de 6 (cinza = gasto,
// listrado = previsto, vermelho = passou) e a nota embaixo.
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { ModuleIcon, ProgressBar, Text, makeStyles, usePress, type TextTone, usePane } from '@/shared/ui';

export interface BudgetRowProps {
  icon: LucideIcon;
  hue?: number;
  name: string;
  spent: string;
  of: string;
  over: boolean;
  /** 0 a 1 do limite já gasto */
  spentRatio: number;
  /** 0 a 1 do limite ainda previsto */
  plannedRatio: number;
  note: string;
  noteTone: 'secondary' | 'warning' | 'danger';
  onPress?: () => void;
}

const NOTE_TONE: Record<BudgetRowProps['noteTone'], TextTone> = { secondary: 'tertiary', warning: 'warning', danger: 'danger' };

export function BudgetRow(p: BudgetRowProps) {
  const s = useStyles();
  const press = usePress(!p.onPress);
  const { flat, kind } = usePane();
  const loose = flat && kind !== 'window';
  const body = (
    <Animated.View style={[s.row, loose && s.rowPane, press.style]}>
      <ModuleIcon icon={p.icon} hue={p.hue} tone={p.hue === undefined ? 'neutral' : 'module'} />
      <View style={s.body}>
        <View style={s.top}>
          <Text variant="item" numberOfLines={1} style={s.name}>
            {p.name}
          </Text>
          <Text variant="chip" numeric numberOfLines={1}>
            <Text variant="chip" tone={p.over ? 'danger' : 'primary'} style={s.bold}>
              {p.spent}
            </Text>
            {loose && <Text variant="chip" tone="tertiary">{` de ${p.of}`}</Text>}
          </Text>
        </View>
        <ProgressBar value={p.spentRatio} planned={p.plannedRatio} tone={p.over ? 'danger' : 'neutral'} thickness="budget" label={`${p.name}: ${p.spent} de ${p.of}`} />
        {!loose ? (
          // No celular o limite desce para a linha da nota: o nome da categoria cabe inteiro.
          <View style={s.top}>
            <Text variant="micro" tone={NOTE_TONE[p.noteTone]} numberOfLines={1} style={s.name}>
              {p.note}
            </Text>
            <Text variant="micro" tone="tertiary" numeric>{`de ${p.of}`}</Text>
          </View>
        ) : p.noteTone !== 'secondary' ? (
          <Text variant="micro" tone={NOTE_TONE[p.noteTone]}>
            {p.note}
          </Text>
        ) : null}
      </View>
    </Animated.View>
  );
  if (!p.onPress) return body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={p.name} onPress={p.onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      {body}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3.5] },
  rowPane: { paddingVertical: t.space[2] },
  body: { flex: 1, minWidth: 0, gap: t.space[2] },
  top: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  name: { flex: 1, minWidth: 0 },
  bold: { fontFamily: t.type.pillLabel.font },
}));
