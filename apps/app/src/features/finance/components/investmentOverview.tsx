// Blocos da tela Investimentos (protótipo "Glife — Investimentos"): cabeçalho dos gráficos, números em dupla, rosca de
// distribuição, linha de ativo com a participação e a folha que escolhe o ativo do aporte ou resgate.
import { ALLOCATION_GROUPS, distribution, type AllocationGroup, type DistributionBy, type Portfolio, type PositionedAsset, type Targets } from '@glife/domain/finance';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { Card, Chip, ListGroup, ModuleIcon, NavRow, Sheet, Tag, Text, assetHue, makeStyles, usePress, useTheme, type TextTone } from '@/shared/ui';

import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { KIND_ICONS } from './assetKindIcons';
import { compactMoney } from './charts/chartFormat';
import { Donut } from './charts/Donut';
import { nextSelection } from './charts/investGeometry';
import { MONEY_MASK } from './format';
import { shareText } from './investmentFormat';

// ---------- Cabeçalho do gráfico ----------

export function ChartHeader({ caption, value, tone = 'primary', badge, badgeTone = 'tonal' }: { caption: string; value: string; tone?: TextTone; badge?: string; badgeTone?: 'tonal' | 'success' | 'danger' | 'neutral' }) {
  const s = useStyles();
  return (
    <View style={s.chartHead}>
      <View style={s.grow}>
        <Text variant="micro" tone="tertiary" numberOfLines={1}>
          {caption}
        </Text>
        <Text variant="title2" tone={tone} numeric numberOfLines={1}>
          {value}
        </Text>
      </View>
      {badge ? <Tag label={badge} tone={badgeTone} /> : null}
    </View>
  );
}

// ---------- Números ----------

export interface StatItem {
  label: string;
  value: string;
  sub: string;
  tone?: TextTone;
}

export function StatPairs({ items }: { items: readonly StatItem[] }) {
  const s = useStyles();
  return (
    <View style={s.stats}>
      {items.map((x) => (
        <View key={x.label} style={s.statCell}>
          <View style={s.stat}>
            <Text variant="micro" tone="tertiary">
              {x.label}
            </Text>
            <Text variant="emphasis" tone={x.tone ?? 'primary'} numeric numberOfLines={1} adjustsFontSizeToFit>
              {x.value}
            </Text>
            <Text variant="micro" tone="tertiary" numeric>
              {x.sub}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

// ---------- Distribuição ----------

const GROUPINGS: readonly { value: DistributionBy; label: string }[] = [
  { value: 'class', label: 'Classe' },
  { value: 'liquidity', label: 'Liquidez' },
  { value: 'institution', label: 'Instituição' },
];
/** Fora das classes, as cores seguem a ordem das fatias; "não informada" e "Outras" ficam no tom neutro. */
const SLICE_COLORS: readonly AllocationGroup[] = ['fixed_income', 'crypto', 'stocks', 'reits', 'funds'];
const colorKey = (by: DistributionBy, key: string, i: number): AllocationGroup =>
  by === 'class' ? (ALLOCATION_GROUPS.find((g) => g === key) ?? 'other') : key === 'unknown' || key === 'rest' ? 'other' : (SLICE_COLORS[i] ?? 'other');

export function DistributionCard({ portfolio: p, targets }: { portfolio: Portfolio; targets: Targets | null }) {
  const s = useStyles();
  const t = useTheme();
  const { money, hidden } = useMoneyFormat();
  const [by, setBy] = useState<DistributionBy>('class');
  const [selected, setSelected] = useState<string | null>(null);
  const slices = distribution(p, by).map((x, i) => ({ ...x, value: x.total, color: t.colors.chart[colorKey(by, x.key, i)] }));
  const sel = slices.find((x) => x.key === selected);
  const target = (key: string) => (by === 'class' && targets ? ` · meta ${targets[key as AllocationGroup]}%` : '');
  return (
    <Card gap={t.space[4]}>
      <View style={s.chips}>
        {GROUPINGS.map((g) => (
          <Chip
            key={g.value}
            label={g.label}
            size="sm"
            selected={by === g.value}
            onPress={() => {
              setBy(g.value);
              setSelected(null);
            }}
          />
        ))}
      </View>
      <View style={s.alloc}>
        <Donut
          key={by}
          slices={slices}
          selected={selected}
          onSelect={setSelected}
          size={t.size.donutCompact}
          center={
            <>
              <Text variant="tab" tone="tertiary">
                {sel ? shareText(sel.share) : 'Total'}
              </Text>
              <Text variant="amount" numeric numberOfLines={1}>
                {hidden ? MONEY_MASK : compactMoney(sel?.total ?? p.total)}
              </Text>
            </>
          }
          accessibilityLabel={`Distribuição: ${slices.map((x) => `${x.label} ${shareText(x.share)}`).join(', ')}`}
        />
        <View style={s.legend}>
          {slices.map((x) => (
            <Pressable key={x.key} accessibilityRole="button" accessibilityState={{ selected: selected === x.key }} onPress={() => setSelected(nextSelection(selected, x.key))} style={[s.legendRow, selected !== null && selected !== x.key && s.dim]}>
              <View style={[s.dot, { backgroundColor: x.color }]} />
              <View style={s.grow}>
                <Text variant="caption" numberOfLines={2}>
                  {x.label}
                </Text>
                <Text variant="tab" tone="tertiary" numeric>
                  {money(x.total) + target(x.key)}
                </Text>
              </View>
              <Text variant="caption" numeric style={s.strong}>
                {shareText(x.share)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Card>
  );
}

// ---------- Ativo na lista ----------

export function HoldingRow({ item, sub, share, width, value, change, changeTone, onPress }: {
  item: PositionedAsset;
  sub: string;
  /** fração da carteira (0–1) */
  share: number;
  /** barra em relação ao maior ativo (0–1) */
  width: number;
  value: string;
  change: string;
  changeTone: TextTone;
  onPress: () => void;
}) {
  const s = useStyles();
  const t = useTheme();
  const press = usePress();
  const { asset } = item;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${asset.name}, ${value}, ${change} no último mês`} onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
      <Animated.View style={[s.row, press.style]}>
        <ModuleIcon icon={KIND_ICONS[asset.kind]} hue={assetHue[asset.kind]} />
        <View style={s.rowTexts}>
          <View style={s.rowMain}>
            <View style={s.rowName}>
              <Text variant="item" numberOfLines={2}>
                {asset.name}
              </Text>
              <Text variant="caption" tone="tertiary" numberOfLines={1}>
                {sub}
              </Text>
            </View>
            <View style={s.right}>
              <Text variant="amount" numeric>
                {value}
              </Text>
              <Text variant="caption" tone={changeTone} numeric>
                {change}
              </Text>
            </View>
          </View>
          <View style={s.shareLine}>
            <View style={s.track}>
              <View style={[s.fill, { width: `${Math.max(width, 0) * 100}%`, backgroundColor: t.colors.accent }]} />
            </View>
            <Text variant="tab" tone="tertiary" numeric align="right" style={s.share}>
              {`${Math.round(share * 100)}%`}
            </Text>
          </View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

// ---------- Aportar ou resgatar ----------

export type FlowAction = 'contribution' | 'withdrawal';

export function PickAssetSheet({ action, assets, onClose, onPick, onNew }: { action: FlowAction | null; assets: readonly PositionedAsset[]; onClose: () => void; onPick: (id: string, action: FlowAction) => void; onNew: () => void }) {
  const s = useStyles();
  const { money } = useMoneyFormat();
  // Guarda a última ação: o texto não muda enquanto a folha desce.
  const [last, setLast] = useState<FlowAction>('contribution');
  if (action && action !== last) setLast(action);
  const buying = last === 'contribution';
  return (
    <Sheet visible={action !== null} onClose={onClose} title={buying ? 'Aportar em qual ativo?' : 'Resgatar de qual ativo?'}>
      <ScrollView style={s.sheetScroll} contentContainerStyle={s.sheetContent}>
        <ListGroup>
          {assets.map(({ asset, position }) => (
            <NavRow key={asset.id} icon={KIND_ICONS[asset.kind]} hue={assetHue[asset.kind]} iconSize="md" label={asset.name} meta={money(position.current)} onPress={() => onPick(asset.id, last)} />
          ))}
          {buying && <NavRow icon={Plus} iconSize="md" accent label="Novo ativo" onPress={onNew} />}
        </ListGroup>
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: t.type.button.font },
  chartHead: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: t.space[3] },
  stats: { flexDirection: 'row', flexWrap: 'wrap', margin: -t.space[1.5] },
  statCell: { width: '50%', padding: t.space[1.5] },
  stat: { flexGrow: 1, backgroundColor: t.colors.card, borderRadius: t.radius.tile, paddingVertical: t.space[3.5], paddingHorizontal: t.space[4], gap: t.space[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  alloc: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  legend: { flex: 1, minWidth: 0, gap: t.space[1] },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingVertical: t.space[1] },
  dim: { opacity: t.opacity.faint },
  dot: { width: t.size.dot, height: t.size.dot, borderRadius: t.radius.full },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.listRow, paddingVertical: t.space[3] },
  rowTexts: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  rowMain: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  rowName: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  shareLine: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[0.5] },
  track: { flex: 1, height: t.size.trackThin, borderRadius: t.radius.full, backgroundColor: t.colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full },
  share: { width: t.size.shareColumn },
  right: { flexShrink: 0, alignItems: 'flex-end', gap: t.space[0.5] },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingBottom: t.space[2] },
}));
