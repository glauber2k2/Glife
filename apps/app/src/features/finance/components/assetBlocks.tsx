// Blocos do detalhe do ativo (protótipo "Glife — Investimentos"): posição, de onde vem o retorno, proventos por mês e
// a ficha do ativo. Só desenham: os números chegam prontos da tela.
import type { Month } from '@glife/domain/finance';
import { View } from 'react-native';

import { Card, Text, makeStyles, useTheme, type TextTone } from '@/shared/ui';

import { monthAbbr } from './charts/chartFormat';

export interface PositionItem {
  label: string;
  value: string;
  tone?: TextTone;
}

export function PositionCard({ items }: { items: readonly PositionItem[] }) {
  const s = useStyles();
  return (
    <Card style={s.grid}>
      {items.map((x) => (
        <View key={x.label} style={s.cell}>
          <Text variant="micro" tone="tertiary">
            {x.label}
          </Text>
          <Text variant="emphasis" tone={x.tone ?? 'primary'} numeric numberOfLines={1} adjustsFontSizeToFit>
            {x.value}
          </Text>
        </View>
      ))}
    </Card>
  );
}

/** Valorização e proventos: a barra compara o tamanho de cada parte (perda aparece em vermelho). */
export function ReturnSources({ total, totalTone, growth, dividends, signed }: { total: string; totalTone: TextTone; growth: number; dividends: number; signed: (cents: number) => string }) {
  const s = useStyles();
  const t = useTheme();
  const parts = [
    { label: 'Valorização', value: growth, color: growth < 0 ? t.colors.dangerStrong : t.colors.accent },
    { label: 'Proventos recebidos', value: dividends, color: t.colors.success },
  ];
  return (
    <Card gap={t.space[3.5]}>
      <View style={s.between}>
        <Text variant="emphasis" style={s.grow}>
          De onde vem seu retorno
        </Text>
        <Text variant="emphasis" tone={totalTone} numeric>
          {total}
        </Text>
      </View>
      <View style={s.bar}>
        {parts.map((x) => (x.value !== 0 ? <View key={x.label} style={[s.barPart, { flexGrow: Math.abs(x.value), backgroundColor: x.color }]} /> : null))}
      </View>
      <View style={s.parts}>
        {parts.map((x) => (
          <View key={x.label} style={s.part}>
            <View style={[s.dot, { backgroundColor: x.color }]} />
            <Text variant="caption" tone="secondary" style={s.grow}>
              {x.label}
            </Text>
            <Text variant="caption" numeric style={s.strong}>
              {signed(x.value)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function DividendCard({ months, last, yieldText, summary }: { months: readonly { month: Month; total: number }[]; last: { value: string; sub: string } | null; yieldText: string; summary: string }) {
  const s = useStyles();
  const t = useTheme();
  const max = Math.max(1, ...months.map((m) => m.total));
  return (
    <Card gap={t.space[3]}>
      <View style={s.bars} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {months.map((m, i) => (
          <View
            key={m.month}
            style={[
              s.monthBar,
              { height: `${Math.max(m.total / max, 0) * 100}%` },
              i === months.length - 1 && s.monthNow,
            ]}
          />
        ))}
      </View>
      <View style={s.between}>
        {[0, 5, 11].map((i) => (
          <Text key={i} variant="tab" tone="tertiary" numeric>
            {months[i] ? `${monthAbbr(months[i].month)}/${months[i].month.slice(2, 4)}` : ''}
          </Text>
        ))}
      </View>
      <View style={s.pair}>
        <View style={s.pairItem}>
          <Text variant="micro" tone="tertiary">
            Último pagamento
          </Text>
          <Text variant="amount" numeric>
            {last?.value ?? '—'}
          </Text>
          <Text variant="micro" tone="tertiary" numeric>
            {last?.sub ?? ''}
          </Text>
        </View>
        <View style={s.pairItem}>
          <Text variant="micro" tone="tertiary">
            Retorno em proventos
          </Text>
          <Text variant="amount" tone="success" numeric>
            {yieldText}
          </Text>
          <Text variant="micro" tone="tertiary">
            do investido, 12 meses
          </Text>
        </View>
      </View>
    </Card>
  );
}

export function AboutCard({ rows }: { rows: readonly { label: string; value: string }[] }) {
  const s = useStyles();
  return (
    <Card padding="none" style={s.about}>
      {rows.map((r, i) => (
        <View key={r.label} style={[s.aboutRow, i > 0 && s.rule]}>
          <Text variant="small" tone="tertiary">
            {r.label}
          </Text>
          <Text variant="small" align="right" numeric style={s.aboutValue}>
            {r.value}
          </Text>
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  grow: { flex: 1, minWidth: 0 },
  strong: { fontFamily: t.type.button.font },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[4.5] },
  cell: { width: '50%', paddingRight: t.space[3], gap: t.space[0.5] },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[3] },
  bar: { flexDirection: 'row', height: t.size.trackThick, gap: t.space[0.5] },
  barPart: { flexBasis: 0, minWidth: t.space[1], borderRadius: t.radius.full },
  parts: { gap: t.space[2] },
  part: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  dot: { width: t.size.dot, height: t.size.dot, borderRadius: t.radius.full },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[1.5], height: t.size.dividendBars },
  monthBar: { flex: 1, minHeight: t.size.barEmpty, borderRadius: t.size.barRadius, backgroundColor: t.colors.border },
  monthNow: { backgroundColor: t.colors.accent },
  pair: { flexDirection: 'row', gap: t.space[4], paddingTop: t.space[3], borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  pairItem: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  about: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[4], minHeight: t.size.listRowSmall, paddingVertical: t.space[2.5] },
  rule: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  aboutValue: { flex: 1, minWidth: 0, fontFamily: t.type.chip.font },
}));
