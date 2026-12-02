// Entradas para Gráficos: o bloco-resumo "Últimos 6 meses" em Finanças (miniatura das barras, sem toque) e
// "Mês até agora" em Hoje (saldo disponível e projeção do mês).
import { chartPeriod, monthBuckets } from '@glife/domain/finance';
import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Card, Icon, SectionHeader, Text, makeStyles, useTheme } from '@/shared/ui';

import { useFinanceMaybe } from '../../hooks/FinanceData';
import { useChartsSource } from '../../hooks/useCharts';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { MoneyEyeButton } from '../MoneyEyeButton';
import { Block } from '../ui';
import { BarChart } from './BarChart';
import { monthLower } from './chartFormat';
import { homeBalances } from './homeBalances';
import { flowAria, flowSlots } from './slots';

function Header({ title }: { title: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.header}>
      <Text variant="label" tone="tertiary">
        {title}
      </Text>
      <View style={s.link}>
        <Text variant="small" tone="accent" style={s.semibold}>
          Gráficos
        </Text>
        <Icon icon={ChevronRight} size={t.icon.small} color="accentInk" />
      </View>
    </View>
  );
}

/** Finanças: miniatura de 6 meses (56 px) e o saldo do mês; o bloco inteiro abre Gráficos em 6 meses. */
export function ChartsSummaryBlock() {
  const fmt = useMoneyFormat();
  const { signed } = fmt;
  const s = useStyles();
  const t = useTheme();
  const src = useChartsSource();
  if (!src) return null;
  const buckets = monthBuckets(src.entries, chartPeriod('6m', src.thisMonth).months);
  const now = buckets[buckets.length - 1]!;
  const net = now.income.confirmed - now.expense.confirmed;
  return (
    <Block>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${flowAria('Últimos 6 meses de entradas e saídas', 'Últimos 6 meses', buckets, true, fmt)} Saldo de ${monthLower(src.thisMonth)} ${signed(net)}. Abrir gráficos.`}
        onPress={() => router.push({ pathname: '/financas/graficos', params: { modo: '6m', de: 'Finanças' } })}
        style={({ pressed }) => [s.press, pressed && s.pressed]}
      >
        <Header title="Últimos 6 meses" />
        <View style={s.mini} pointerEvents="none">
          <BarChart slots={flowSlots(buckets, src.today, fmt)} barWidth={t.size.barThin} plotHeight={t.size.chartBarsMini} accessibilityLabel="" mini resetKey="mini" />
        </View>
        <View style={s.line}>
          <Text variant="chip" tone="secondary" style={s.regular}>{`Saldo de ${monthLower(src.thisMonth)}`}</Text>
          <Text variant="chip" tone={fmt.toneOf(net < 0 ? 'danger' : 'success', 'tertiary')} numeric style={s.semibold}>
            {signed(net)}
          </Text>
        </View>
      </Pressable>
    </Block>
  );
}

/** Início: tocar no cartão abre Finanças; o link abre Gráficos do mês. */
export function MonthSoFarBlock() {
  const fmt = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const src = useChartsSource();
  if (!src || src.data.accounts.length === 0) return null;
  const { available, projected, accessibilityLabel } = homeBalances(src, fmt);
  return (
    <View style={s.section}>
      <SectionHeader
        title="Mês até agora"
        accessory={<MoneyEyeButton />}
        actionLabel="Gráficos"
        onAction={() => router.push({ pathname: '/financas/graficos', params: { modo: 'mes', mes: src.thisMonth, de: 'Início' } })}
      />
      <Card onPress={() => router.navigate('/financas')} accessibilityLabel={accessibilityLabel} gap={t.space[3.5]}>
        <View style={s.balance}>
          <Text variant="small" tone="tertiary">{available.label}</Text>
          <Text variant="big" numeric style={s.amount}>{available.amount}</Text>
        </View>
        <View style={s.line}>
          <Text variant="small" tone="secondary">{projected.label}</Text>
          <Text variant="item" numeric>{projected.amount}</Text>
        </View>
      </Card>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  balance: { gap: t.space[0.5] },
  regular: { fontFamily: t.type.body.font },
  semibold: { fontFamily: t.type.button.font },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: t.space[3] },
  link: { flexDirection: 'row', alignItems: 'center', gap: t.space[0.5] },
  press: { gap: t.space[3] },
  pressed: { opacity: t.opacity.pressed },
  mini: { marginTop: t.space[1] },
  line: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: t.space[3], rowGap: t.space[1] },
  section: { gap: t.space[3] },
  amount: { fontSize: t.type.title.fontSize + t.space[0.5], lineHeight: t.type.title.lineHeight + t.space[0.5] },
}));

/** Bloco de Hoje: só existe com sessão (o provedor de Finanças tem repositório). */
export function TodayFinanceBlock() {
  return useFinanceMaybe() ? <MonthSoFarBlock /> : null;
}
