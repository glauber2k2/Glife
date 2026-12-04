// Blocos do detalhe do ativo (protótipo "Glife — Investimentos"): posição, de onde vem o retorno, proventos por mês e
// a ficha do ativo. Só desenham: os números chegam prontos da tela.
import type { Month } from '@glife/domain/finance';
import { RefreshCw } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Card, Icon, Text, makeStyles, useReduceMotion, useTheme, type TextTone } from '@/shared/ui';

import { monthAbbr } from './charts/chartFormat';
import { GrowBar } from './investmentList';

/** "Atualizar" com a seta girando enquanto a cotação é pedida. */
export function RefreshLink({ busy, onPress }: { busy: boolean; onPress: () => void }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (!busy || reduceMotion) return;
    turn.set(withRepeat(withTiming(1, { duration: t.motion.spin, easing: Easing.linear }), -1, false));
    return () => {
      cancelAnimation(turn);
      turn.set(0);
    };
  }, [busy, reduceMotion, turn, t.motion.spin]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={onPress} hitSlop={t.touch.hitSlop * 2} style={s.refresh}>
      <Animated.View style={spin}>
        <Icon icon={RefreshCw} size={t.icon.tiny} color="accentInk" />
      </Animated.View>
      <Text variant="note" tone="accent" style={s.strong}>
        Atualizar
      </Text>
    </Pressable>
  );
}

export interface PositionItem {
  label: string;
  value: string;
  tone?: TextTone;
  /** valor que falta informar: abre a edição */
  onPress?: () => void;
}

export function PositionCard({ items }: { items: readonly PositionItem[] }) {
  const s = useStyles();
  return (
    <Card padding="none" style={s.grid}>
      {items.map((x) => (
        <Pressable key={x.label} disabled={!x.onPress} accessibilityRole={x.onPress ? 'button' : undefined} onPress={x.onPress} style={s.cell}>
          <Text variant="micro" tone="tertiary">
            {x.label}
          </Text>
          <Text variant="emphasis" tone={x.tone ?? 'primary'} numeric numberOfLines={1} adjustsFontSizeToFit>
            {x.value}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

/** Valorização e proventos: a barra compara o tamanho de cada parte (perda aparece em vermelho). */
export function ReturnSources({ total, totalTone, growth, dividends, note, signed }: { total: string; totalTone: TextTone; growth: number; dividends: number; note: string; signed: (cents: number) => string }) {
  const s = useStyles();
  const t = useTheme();
  const parts = [
    { label: 'Valorização das cotas', value: growth, color: growth < 0 ? t.colors.dangerStrong : t.colors.accent },
    { label: 'Proventos recebidos', value: dividends, color: t.colors.success },
  ];
  return (
    <Card padding="none" gap={t.space[3.5]} style={s.card}>
      <View style={s.between}>
        <Text variant="emphasis" style={s.grow}>
          De onde vem seu retorno
        </Text>
        <Text variant="emphasis" tone={totalTone} numeric>
          {total}
        </Text>
      </View>
      <View style={s.bar}>
        {parts.map((x) => (x.value !== 0 ? <GrowBar key={x.label} axis="x" delay={t.motion.barDelay} style={[s.barPart, { flexGrow: Math.abs(x.value), backgroundColor: x.color }]} /> : null))}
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
      <Text variant="note" tone="tertiary" numeric style={s.noteText}>
        {note}
      </Text>
    </Card>
  );
}

export function DividendCard({ months, last, yieldText, summary }: { months: readonly { month: Month; total: number }[]; last: { value: string; sub: string } | null; yieldText: string; summary: string }) {
  const s = useStyles();
  const t = useTheme();
  const max = Math.max(1, ...months.map((m) => m.total));
  return (
    <Card padding="none" gap={t.space[3]} style={[s.card, s.cardLow]}>
      <View style={s.bars} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {months.map((m, i) => (
          <GrowBar
            key={m.month}
            axis="y"
            delay={i * t.motion.barStagger}
            style={[
              s.monthBar,
              { height: `${Math.max(m.total / max, 0) * 100}%` },
              i === months.length - 1 && s.monthNow,
            ]}
          />
        ))}
      </View>
      <View style={s.between}>
        {[0, 6, 11].map((i) => (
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
            sobre o investido, 12 meses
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
  refresh: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], marginLeft: t.space[1] },
  card: { paddingVertical: t.space[4.5], paddingHorizontal: t.space[4] },
  cardLow: { paddingBottom: t.space[4] },
  noteText: { lineHeight: t.type.caption.lineHeight },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[4.5], paddingVertical: t.space[4.5], paddingLeft: t.space[4], paddingRight: t.space[1] },
  cell: { width: '50%', paddingRight: t.space[3], gap: t.space[0.5] },
  between: { flexDirection: 'row', justifyContent: 'space-between', gap: t.space[3] },
  bar: { flexDirection: 'row', height: t.size.returnBar, gap: t.size.barEmpty },
  barPart: { flexBasis: 0, minWidth: t.space[1], borderRadius: t.radius.full },
  parts: { gap: t.space[2] },
  part: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  dot: { width: t.size.dot, height: t.size.dot, borderRadius: t.radius.full },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[1.5], height: t.size.dividendBars },
  monthBar: { flex: 1, minHeight: t.size.barEmpty, borderRadius: t.radius.bar, backgroundColor: t.colors.border },
  monthNow: { backgroundColor: t.colors.accent },
  pair: { flexDirection: 'row', gap: t.space[4], paddingTop: t.space[3], borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  pairItem: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  about: { paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  aboutRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[4], minHeight: t.size.listRowSmall, paddingVertical: t.space[2.5] },
  rule: { borderTopWidth: t.hairline, borderTopColor: t.colors.hairline },
  aboutValue: { flex: 1, minWidth: 0, fontFamily: t.type.chip.font },
}));
