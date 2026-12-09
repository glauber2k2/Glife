// Entradas para Gráficos: "Mês até agora" em Hoje (saldo disponível e projeção do mês).
import { router } from 'expo-router';
import { View } from 'react-native';

import { Card, SectionHeader, Text, makeStyles, useTheme } from '@/shared/ui';

import { useFinanceMaybe } from '../../hooks/FinanceData';
import { useChartsSource } from '../../hooks/useCharts';
import { useMoneyFormat } from '../../hooks/useMoneyFormat';
import { MoneyEyeButton } from '../MoneyEyeButton';
import { homeBalances } from './homeBalances';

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
