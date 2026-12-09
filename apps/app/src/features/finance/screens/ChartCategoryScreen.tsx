// Gráfico da categoria (protótipo v2, `is.graficoCat`; antes "Glife Gráficos", seção 3): uma categoria (ou "Outras") no período — total, comparação com o período
// anterior, orçamento do mês, barras por mês e lançamentos, mais recentes primeiro. Estouro: só o número em vermelho.
import { categoryBreakdown, categoryDetail, chartPeriod, lastDayOf, NO_CATEGORY, OTHER_CATEGORIES, type CategoryColor, type ChartMode, type ChartEntry, type Month } from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useMemo } from 'react';
import { View } from 'react-native';

import { MoneyFade } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Card, ListGroup, OverflowMenu, Reveal, Screen, SectionHeader, Text, makeStyles, useTheme, type OverflowMenuItem } from '@/shared/ui';

import { BarChart } from '../components/charts/BarChart';
import { BigAmount, ChartSection, Empty, SpendTrack } from '../components/charts/ChartBlocks';
import { MODE_SHORT, dayMonth, monthLower, outflow, periodLabel, previousLabel, signedPct } from '../components/charts/chartFormat';
import { categoryNames, expenseSlots, flowAria, sliceName } from '../components/charts/slots';

import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { categoryHue, categoryIcon } from '../components/categories';
import { FinanceRow, InfoNote } from '../components/kit';
import { useChartsSource } from '../hooks/useCharts';

const MODE_PARAM: Record<string, ChartMode> = { mes: 'month', '6m': '6m', '12m': '12m' };
const monthOk = (m: unknown): m is Month => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

export function ChartCategoryScreen() {
  const fmt = useMoneyFormat();
  const { money, signed } = fmt;
  const s = useStyles();
  const t = useTheme();
  const params = useLocalSearchParams<{ categoria: string; modo?: string; mes?: string }>();
  const src = useChartsSource();
  const mode = MODE_PARAM[params.modo ?? ''] ?? '6m';

  const view = useMemo(() => {
    if (!src) return null;
    const anchor = monthOk(params.mes) && params.mes <= src.thisMonth ? params.mes : src.thisMonth;
    const period = chartPeriod(mode, anchor);
    const key = params.categoria;
    // "Outras" é o resto do período: as mesmas categorias que a tela Gráficos agrupou.
    const ids =
      key === OTHER_CATEGORIES
        ? (categoryBreakdown(src.entries, period.months).find((x) => x.key === OTHER_CATEGORIES)?.categoryIds ?? [])
        : [key === NO_CATEGORY ? null : key];
    const detail = categoryDetail(src.entries, ids, period, src.data.budgets, src.today);
    const categories = new Map(src.data.categories.map((c) => [c.id, c]));
    const accounts = new Map(src.data.accounts.map((a) => [a.id, a.name]));
    return { period, key, ids, detail, categories, accounts };
  }, [src, mode, params.mes, params.categoria]);

  if (!src || !view) return <Screen>{null}</Screen>;
  const { period, key, ids, detail, categories, accounts } = view;
  const outras = key === OTHER_CATEGORIES;
  const name = sliceName({ key }, categories);
  const periodText = periodLabel(period);
  const prevName = previousLabel(period);
  const cmp =
    detail.previous === null || !prevName
      ? 'Sem dados do período anterior.'
      : detail.previous > 0
        ? `${signed(detail.total - detail.previous)} (${signedPct((detail.total - detail.previous) / detail.previous)}) em relação a ${prevName}`
        : `Sem gastos em ${prevName}.`;
  const b = detail.budget;
  const over = b !== null && b.spent > b.budget;
  const chartCurrent = period.mode === 'month' ? period.anchor : src.thisMonth;
  const resetKey = `${mode}-${period.anchor}-${key}`;

  const months = detail.byMonth.length || 1;
  const average = Math.round(detail.byMonth.reduce((sum, m) => sum + m.expense.confirmed, 0) / months);
  const editable = !outras && key !== NO_CATEGORY;
  const menu: OverflowMenuItem[] = editable
    ? [{ label: 'Editar categoria', icon: Pencil, onPress: () => router.push({ pathname: '/financas/categoria/[id]', params: { id: key } }) }]
    : [];

  return (
    <Screen
      header={
        <BackHeader
          title={name}
          subtitle={`Categoria · ${MODE_SHORT[mode]}`}
          backLabel="Gráficos"
          fallback="/financas"
          right={menu.length ? <OverflowMenu label={`Mais opções de ${name}`} items={menu} /> : undefined}
        />
      }
    >
      <MoneyFade>
        <Reveal>
          <View style={s.hero}>
            {outras && ids.length > 0 && (
              <Text variant="small" tone="tertiary">
                {categoryNames(ids, categories).join(', ')}
              </Text>
            )}
            <Text variant="small" tone="tertiary">
              {`Gasto em ${period.mode === 'month' ? monthLower(period.anchor) : periodText.charAt(0).toLowerCase() + periodText.slice(1)}`}
            </Text>
            <BigAmount value={detail.total} size="big" />
            <Text variant="small" tone="secondary" numeric>
              {cmp}
            </Text>
            {detail.planned > 0 && (
              <Text variant="small" tone="tertiary" numeric>
                {`Mais ${money(detail.planned)} previsto até ${dayMonth(lastDayOf(src.thisMonth))}`}
              </Text>
            )}
          </View>
          {b ? (
            <ChartSection key="budget" title={`Orçamento de ${monthLower(b.month)}`} gap={t.space[3]}>
              <View style={s.budgetRow}>
                <Text variant="small" tone="secondary" numeric>{`${money(b.spent)} de ${money(b.budget)}`}</Text>
                <Text variant="small" tone={fmt.toneOf(over ? 'danger' : 'secondary', 'secondary')} numeric>
                  {over ? `Passou ${money(b.spent - b.budget)} do limite` : `Restam ${money(b.budget - b.spent)}`}
                </Text>
              </View>
              <SpendTrack spent={b.spent} planned={b.planned} budget={b.budget} />
            </ChartSection>
          ) : editable ? (
            <InfoNote key="budget">Sem orçamento: defina em Orçamentos.</InfoNote>
          ) : null}
          <ChartSection key="months" title="Por mês" meta={`média ${money(average)}`}>
            <BarChart
              slots={expenseSlots(detail.byMonth, chartCurrent, fmt)}
              barWidth={mode === '12m' ? t.size.barCategoryThin : t.size.barCategory}
              plotHeight={t.size.chartBarsCategory}
              accessibilityLabel={flowAria(`${name} por mês`, periodText, detail.byMonth, false, fmt)}
              resetKey={resetKey}
            />
          </ChartSection>
          <EntryList key="list" entries={detail.entries} outras={outras} categories={categories} accounts={accounts} />
        </Reveal>
      </MoneyFade>
    </Screen>
  );
}

/** Lançamentos do período, mais recentes primeiro; previsto com a etiqueta e o valor em cinza. */
function EntryList(p: {
  entries: ChartEntry[];
  outras: boolean;
  categories: ReadonlyMap<string, { name: string; icon: string; color: CategoryColor }>;
  accounts: ReadonlyMap<string, string>;
}) {
  const fmt = useMoneyFormat();
  const s = useStyles();
  const catName = (id: string | null) => (id === null ? 'Sem categoria' : (p.categories.get(id)?.name ?? 'Categoria excluída'));
  return (
    <View style={s.section}>
      <SectionHeader title="Lançamentos" meta={p.entries.length ? `${p.entries.length}` : undefined} />
      {p.entries.length === 0 ? (
        <Card>
          <Empty>Nenhum lançamento nesta categoria no período.</Empty>
        </Card>
      ) : (
        <ListGroup>
          {p.entries.map((e) => {
            const cat = e.category_id ? p.categories.get(e.category_id) : undefined;
            return (
              <FinanceRow
                key={e.key}
                icon={categoryIcon(cat?.icon)}
                hue={categoryHue(cat?.color)}
                title={e.description || catName(e.category_id)}
                tag={e.planned ? { label: 'Previsto', tone: 'neutral' } : null}
                meta={[dayMonth(e.date), p.outras ? catName(e.category_id) : null, p.accounts.get(e.account_id)].filter(Boolean).join(' · ')}
                value={outflow(e.amount, fmt)}
                valueTone={e.planned ? 'planned' : 'default'}
              />
            );
          })}
        </ListGroup>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[1.5] },
  section: { gap: t.space[3] },
  budgetRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: t.space[3], rowGap: t.space[1] },
}));
