// Blocos da tela Investimentos (protótipo "Glife — Investimentos"): cabeçalho dos gráficos, números em dupla, rosca de
// distribuição e a folha que escolhe o ativo do aporte ou resgate.
import { ALLOCATION_GROUPS, distribution, type DistributionBy, type Portfolio, type PositionedAsset } from '@glife/domain/finance';
import { Plus } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { Card, Chip, ListGroup, NavRow, Sheet, Tag, Text, assetHue, makeStyles, useTheme, type TextTone, usePane } from '@/shared/ui';

import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { KIND_ICONS } from './assetKindIcons';
import { compactMoney } from './charts/chartFormat';
import { Donut } from './charts/Donut';
import { nextSelection } from './charts/investGeometry';
import { MONEY_MASK } from './format';
import { assetTitle, shareText } from './investmentFormat';
import { useCountUp } from './ui';

// ---------- Números que sobem juntos ----------

/** Fração (0–1) que sobe ao abrir a tela. Só o que está dentro é redesenhado a cada quadro. */
export function Grown({ value, children }: { value: number; children: (fraction: number) => ReactNode }) {
  const t = useTheme();
  const shown = useCountUp(value, 0, t.motion.sweep);
  return children(value === 0 ? 1 : shown / value);
}

// ---------- Cabeçalho do gráfico ----------

export function ChartHeader({ caption, value, tone = 'primary', badge, badgeTone = 'tonal' }: { caption: string; value: string; tone?: TextTone; badge?: string; badgeTone?: 'tonal' | 'success' | 'danger' | 'neutral' }) {
  const s = useStyles();
  return (
    <View style={s.chartHead}>
      <View style={s.chartTexts}>
        <Text variant="micro" tone="tertiary" numberOfLines={1}>
          {caption}
        </Text>
        <Text variant="chartValue" tone={tone} numeric numberOfLines={1}>
          {value}
        </Text>
      </View>
      {badge ? (
        <View>
          <Tag medium label={badge} tone={badgeTone} />
        </View>
      ) : null}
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
  const { flat } = usePane();
  return (
    <View style={s.stats}>
      {items.map((x) => (
        <View key={x.label} style={s.statCell}>
          <View style={[s.stat, flat && s.statPane]}>
            <Text variant="micro" tone="tertiary">
              {x.label}
            </Text>
            <Text variant="stat" tone={x.tone ?? 'primary'} numeric numberOfLines={1} adjustsFontSizeToFit>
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
/** Cor fixa por prazo, mesmo quando falta um deles. */
const BAND_COLOR: Record<string, number> = { d1: 1, d2: 2, long: 5, unknown: 4 };

export function DistributionCard({ portfolio: p }: { portfolio: Portfolio }) {
  const s = useStyles();
  const t = useTheme();
  const { money, hidden } = useMoneyFormat();
  const [by, setBy] = useState<DistributionBy>('class');
  const [selected, setSelected] = useState<string | null>(null);
  const colorOf = (key: string, i: number) => {
    if (by === 'class') return t.colors.chart[ALLOCATION_GROUPS.find((g) => g === key) ?? 'other'];
    return t.colors.slices[by === 'liquidity' ? BAND_COLOR[key]! : i]!;
  };
  const slices = distribution(p, by).map((x, i) => ({ ...x, value: x.total, color: colorOf(x.key, i) }));
  const sel = slices.find((x) => x.key === selected);
  return (
    <Card padding="sm" gap={t.space[4.5]}>
      <View style={s.chips}>
        {GROUPINGS.map((g) => (
          <Chip
            key={g.value}
            label={g.label}
            size="sm"
            inverse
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
          center={
            <>
              <Text variant="tab" tone="tertiary">
                {sel ? shareText(sel.share) : 'Total'}
              </Text>
              <Text variant="amount" numeric numberOfLines={1}>
                {hidden ? MONEY_MASK : sel ? compactMoney(sel.total) : <Grown value={p.total}>{(k) => compactMoney(p.total * k)}</Grown>}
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
                  {money(x.total)}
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
            <NavRow key={asset.id} icon={KIND_ICONS[asset.kind]} hue={assetHue[asset.kind]} iconSize="md" label={assetTitle(asset)} meta={money(position.current)} onPress={() => onPick(asset.id, last)} />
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
  chartHead: { flexWrap: 'wrap', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: t.space[3], minHeight: t.size.moduleIcon + t.space[2] },
  chartTexts: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', gap: t.space[0.5] },
  stats: { flexDirection: 'row', flexWrap: 'wrap', margin: -t.space[1.5] },
  statCell: { width: '50%', padding: t.space[1.5] },
  stat: { flexGrow: 1, backgroundColor: t.colors.card, borderRadius: t.radius.tile, paddingVertical: t.space[3.5], paddingHorizontal: t.space[4], gap: t.space[1] },
  statPane: { backgroundColor: 'transparent', padding: t.space[0], paddingVertical: t.space[0], paddingHorizontal: t.space[0] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  alloc: { flexDirection: 'row', alignItems: 'center', gap: t.space[5] },
  legend: { flex: 1, minWidth: 0, gap: t.space[2.5] },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  dim: { opacity: t.opacity.faint },
  dot: { width: t.size.dot, height: t.size.dot, borderRadius: t.radius.full },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  sheetContent: { paddingBottom: t.space[2] },
}));
