// Linha padrão das listas de Finanças (protótipo v2, `rowify`): bloco de ícone 40 na cor da categoria, título 15/500,
// etiqueta pequena + meta 13, valor tabular à direita com uma linha de apoio, e na ponta chevron, ação tonal ou "…".
import { ChevronRight, Ellipsis, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Button, Icon, IconButton, ModuleIcon, Tag, Text, makeStyles, usePress, useTheme, type TagTone, type TextTone, usePane, useRowHover } from '@/shared/ui';

export type RowValueTone = 'default' | 'positive' | 'planned' | 'danger' | 'muted';

export interface RowTag {
  label: string;
  tone: TagTone;
}

export interface FinanceRowProps {
  icon: LucideIcon;
  /** matiz da categoria; sem ele o bloco é neutro (contas, cartões, transferências) */
  hue?: number;
  title: string;
  /** título apagado e riscado (item no carrinho) */
  struck?: boolean;
  tag?: RowTag | null;
  meta?: string;
  value?: string;
  valueTone?: RowValueTone;
  /** linha pequena sob o valor ("próx. 15/12", "fatura de janeiro") */
  sub?: string;
  chevron?: boolean;
  action?: { label: string; onPress: () => void } | null;
  /** "…" da linha: abre uma folha de ações */
  onMore?: (() => void) | null;
  moreLabel?: string;
  /** controle próprio na ponta (ex.: setas de ordenar), no lugar do "…" */
  trailing?: ReactNode;
  /** aberta ao lado (lista + detalhe) */
  selected?: boolean;
  onPress?: () => void;
}

const VALUE_TONE: Record<RowValueTone, TextTone> = {
  default: 'primary',
  positive: 'success',
  planned: 'secondary',
  danger: 'danger',
  muted: 'tertiary',
};

export function FinanceRow(p: FinanceRowProps) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress(!p.onPress);
  const { flat, kind } = usePane();
  const loose = flat && kind !== 'window';
  const hover = useRowHover();
  const body = (
    <Animated.View style={[s.main, loose && s.mainPane, press.style]}>
      <ModuleIcon icon={p.icon} hue={p.hue} tone={p.hue === undefined ? 'neutral' : 'module'} />
      <View style={s.texts}>
        <Text variant="item" tone={p.struck ? 'tertiary' : 'primary'} numberOfLines={1} style={p.struck && s.struck}>
          {p.title}
        </Text>
        {(!!p.tag || !!p.meta) && (
          <View style={s.metaLine}>
            {p.tag && <Tag label={p.tag.label} tone={p.tag.tone} small />}
            {!!p.meta && (
              <Text variant="caption" tone="tertiary" numberOfLines={1} style={s.shrink}>
                {p.meta}
              </Text>
            )}
          </View>
        )}
      </View>
      {!!p.value && (
        <View style={s.valueCol}>
          <Text variant="amount" tone={VALUE_TONE[p.valueTone ?? 'default']} numeric numberOfLines={1}>
            {p.value}
          </Text>
          {!!p.sub && kind !== 'list' && (
            <Text variant="note" tone="tertiary" numeric numberOfLines={1}>
              {p.sub}
            </Text>
          )}
        </View>
      )}
      {p.chevron && (!loose || hover) && <Icon icon={ChevronRight} size={t.icon.small + t.space[0.5]} color="textQuaternary" />}
    </Animated.View>
  );
  return (
    <View style={s.row}>
      {p.onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={p.title}
          accessibilityState={p.selected === undefined ? undefined : { selected: p.selected }}
          onPress={p.onPress}
          onPressIn={press.onPressIn}
          onPressOut={press.onPressOut}
          style={s.grow}
        >
          {body}
        </Pressable>
      ) : (
        <View style={s.grow}>{body}</View>
      )}
      {p.action && <Button label={p.action.label} variant="secondary" size="sm" selfAlign="center" onPress={p.action.onPress} />}
      {p.trailing}
      {p.onMore && (kind !== 'list' || !p.onPress) && <IconButton icon={Ellipsis} label={p.moreLabel ?? 'Mais opções'} variant="ghost" size={t.size.iconButtonSmall} onPress={p.onMore} />}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  grow: { flex: 1, minWidth: 0 },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    minHeight: t.size.financeRow,
    paddingVertical: t.space[3],
  },
  mainPane: { minHeight: t.space[0], paddingVertical: t.space[1.5] },
  texts: { flex: 1, minWidth: 0, gap: t.space[0.5] + t.hairline },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5], minWidth: 0 },
  shrink: { flexShrink: 1 },
  struck: { textDecorationLine: 'line-through' },
  valueCol: { alignItems: 'flex-end', gap: t.space[0.5] + t.hairline, flexShrink: 0, paddingLeft: t.space[1] },
}));
