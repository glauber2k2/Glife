// Gráficos (protótipo v2, `is.graficos`): período (Mês · 6 meses · 12 meses), resultado do período, Entradas e
// saídas, Para onde foi, Saldo das contas e Patrimônio investido. Entra por Finanças (bloco-resumo e Planejamento) e por Hoje.
import {
  addMonths,
  balanceSeries,
  categoryBreakdown,
  chartPeriod,
  flowTotals,
  lastDayOf,
  portfolioSeries,
  seriesDates,
  type ChartMode,
  type Month,
} from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { ChartPie, Shapes } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { MoneyFade } from '@/shared/lib/MoneyVisibility';
import { BackHeader, OverflowMenu, Reveal, Screen, SegmentedControl, Text, makeStyles, useTheme, type OverflowMenuItem, Columns, Pair } from '@/shared/ui';

import { FlowBlock, LineBlock, WhereBlock } from '../components/charts/ChartBlocks';
import type { CategoryRow } from '../components/charts/CategoryRows';
import { MODE_OPTIONS, dayMonth, monthBounds, monthTitle, periodLabel, signedPct } from '../components/charts/chartFormat';
import { flowBuckets, categoryNames, namesSummary, sliceName } from '../components/charts/slots';

import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { MonthPill } from '../components/kit';
import { useChartsSource } from '../hooks/useCharts';
import { useInvestments } from '../hooks/useInvestments';

const MODE_PARAM: Record<string, ChartMode> = { mes: 'month', '6m': '6m', '12m': '12m' };
export const modeParam = (m: ChartMode) => (m === 'month' ? 'mes' : m);
const monthOk = (m: unknown): m is Month => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export function ChartsScreen() {
  const { signed, balance, toneOf } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const params = useLocalSearchParams<{ modo?: string; mes?: string; de?: string }>();
  const src = useChartsSource();
  const invest = useInvestments();
  const [mode, setMode] = useState<ChartMode>(MODE_PARAM[params.modo ?? ''] ?? '6m');
  const [picked, setPicked] = useState<Month | null>(monthOk(params.mes) ? params.mes : null);

  const view = useMemo(() => {
    if (!src) return null;
    const bounds = monthBounds(src.first, src.thisMonth);
    const month = picked && picked >= bounds.min && picked <= bounds.max ? picked : src.thisMonth;
    const period = chartPeriod(mode, mode === 'month' ? month : src.thisMonth);
    const categories = new Map(src.data.categories.map((c) => [c.id, c]));
    const slices = categoryBreakdown(src.entries, period.months);
    const rows: CategoryRow[] = slices.map((sl, i) => ({
      key: sl.key,
      name: sliceName(sl, categories),
      sub: sl.categoryIds.length > 1 ? namesSummary(categoryNames(sl.categoryIds, categories)) : undefined,
      total: sl.total,
      share: sl.share,
      top: i === 0 && sl.categoryIds.length === 1,
    }));
    const dates = seriesDates(period, src.today);
    const balancePts = balanceSeries(src.data, src.occurrences, src.today, dates);
    const portfolioPts = invest ? portfolioSeries(invest.assets, invest.movements, src.today, dates) : [];
    const banks = src.data.accounts.filter((a) => a.deleted_at === null && !a.archived && a.kind !== 'credit_card').map((a) => a.name);
    return { bounds, month, period, rows, balancePts, portfolioPts, banks };
  }, [src, invest, mode, picked]);

  if (!src || !view) return <Screen>{null}</Screen>;
  const { bounds, month, period, rows, balancePts, portfolioPts, banks } = view;
  const key = `${mode}-${period.anchor}`;
  const periodText = periodLabel(period);
  const includesToday = period.months.includes(src.thisMonth);
  const lastBalance = balancePts[balancePts.length - 1];
  const first = portfolioPts[0];
  const lastPortfolio = portfolioPts[portfolioPts.length - 1];
  const dv = first && lastPortfolio ? lastPortfolio.value - first.value : 0;

  const openCategory = (categoria: string) =>
    router.push({ pathname: '/financas/grafico/[categoria]', params: { categoria, modo: modeParam(mode), mes: period.anchor } });

  const buckets = flowBuckets(src.entries, period);
  const totals = flowTotals(buckets);
  const net = totals.income.confirmed + totals.income.planned - totals.expense.confirmed - totals.expense.planned;
  const withPlanned = totals.income.planned + totals.expense.planned > 0;
  const periodLower = periodText.charAt(0).toLowerCase() + periodText.slice(1);
  const menu: OverflowMenuItem[] = [
    { label: 'Orçamentos', icon: ChartPie, onPress: () => router.push('/financas/orcamentos') },
    { label: 'Categorias', icon: Shapes, onPress: () => router.push('/financas/categorias') },
  ];

  return (
    <Screen
      header={
        <BackHeader
          title="Gráficos"
          subtitle="Finanças"
          backLabel={params.de === 'Início' || params.de === 'Hoje' ? 'Início' : 'Finanças'}
          fallback="/financas"
          right={<OverflowMenu label="Mais opções de Gráficos" items={menu} />}
        />
      }
      toolbar={
        <View style={s.controls}>
          <SegmentedControl label="Período" options={MODE_OPTIONS} value={mode} onChange={setMode} />
          {mode === 'month' ? (
            <MonthPill
              label={monthTitle(month)}
              onPrev={month > bounds.min ? () => setPicked(addMonths(month, -1)) : undefined}
              onNext={month < bounds.max ? () => setPicked(addMonths(month, 1)) : undefined}
            />
          ) : null}
        </View>
      }
    >
      <MoneyFade>
        <Columns
 side={<Reveal>
          <WhereBlock key="where" rows={rows} onOpen={openCategory} />
        </Reveal>}
>
<Reveal>

          <View style={s.hero}>
            <Text variant="small" tone="tertiary">
              {`${net >= 0 ? 'Sobra' : 'Faltou'} em ${periodLower}${withPlanned ? ' · com previstos' : ''}`}
            </Text>
            <Text variant="balance" numeric tone={toneOf(net < 0 ? 'danger' : 'success', 'primary')} numberOfLines={1} adjustsFontSizeToFit>
              {signed(net)}
            </Text>
          </View>
          <FlowBlock
            key="flow"
            buckets={buckets}
            barWidth={mode === '12m' ? t.size.barThin : mode === '6m' ? t.size.bar : t.size.barWide}
            today={src.today}
            periodText={periodText}
            plannedUntil={includesToday ? dayMonth(lastDayOf(src.thisMonth)) : null}
            resetKey={key}
          />
<Pair key="lines">
          <LineBlock
            key="balance"
            title="Saldo das contas"
            right={banks.length ? 'real e previsto' : undefined}
            points={balancePts}
            periodText={periodText}
            emptyText="Nenhum movimento nas contas neste período."
            sub={lastBalance?.future ? { text: `Esperado em ${dayMonth(lastBalance.date)}, com previstos e faturas: ${balance(lastBalance.value)}` } : null}
            resetKey={key}
          />
          <LineBlock
            key="portfolio"
            title="Patrimônio investido"
            points={portfolioPts}
            periodText={periodText}
            emptyText="Nenhum investimento neste período."
            action={{ label: 'Investimentos', onPress: () => router.push('/financas/investimentos') }}
            sub={
              first
                ? {
                    text: `${signed(dv)} · ${signedPct(first.value ? dv / first.value : 0)} no período`,
                    tone: toneOf(dv < 0 ? 'danger' : dv > 0 ? 'success' : 'tertiary', 'tertiary'),
                    strong: true,
                  }
                : null
            }
            resetKey={key}
          />
</Pair>
</Reveal>
</Columns>
      </MoneyFade>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  controls: { gap: t.space[3] },
  hero: { gap: t.space[1] },
}));
