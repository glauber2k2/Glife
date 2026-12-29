// Orçamentos (protótipo v2, `is.orcamentos`): gasto do mês (ou previsto, num mês futuro) contra o total orçado, barra
// única com Gasto · Previsto · Passou do limite, as categorias com orçamento e as sem orçamento ("Definir").
import { addMonths, lastDayOf, monthOf, monthOverview, type BudgetRow as Row, type Category, type Month } from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { ChartColumn, Pencil, Repeat, Shapes } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { MoneyFade } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Card, ListGroup, OverflowMenu, ProgressBar, Reveal, Screen, SectionHeader, Text, makeStyles, useToast, type OverflowMenuItem, Block, Columns } from '@/shared/ui';

import { BudgetLimitSheet } from '../components/BudgetLimitSheet';
import { categoryHue, categoryIcon } from '../components/categories';
import { failureReason } from '../components/errors';
import { monthName, todayIso } from '../components/format';
import { ActionSheetList, BudgetRow, FinanceRow, InfoNote, MonthPill } from '../components/kit';
import { MonthSlide } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { budgetNote, budgetsToCopy } from '../view/planning';

const monthOk = (m: unknown): m is Month => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BudgetsScreen() {
  const { money } = useMoneyFormat();
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const current = monthOf(today);
  const params = useLocalSearchParams<{ mes?: string }>();
  const [month, setMonth] = useState<Month>(monthOk(params.mes) ? params.mes : current);
  const [dir, setDir] = useState(1);
  const { data } = useFinance();
  const { changeBudgets } = useFinanceActions();
  const occurrences = useOccurrences(lastDayOf(addMonths(month, 1)));
  const overview = useMemo(() => (data ? monthOverview(data, occurrences, today, month) : null), [data, occurrences, today, month]);
  const [editing, setEditing] = useState<Row | null>(null);
  const [limitFor, setLimitFor] = useState<{ category: Category; current: number | null } | null>(null);

  if (!data || !overview) return <Screen>{null}</Screen>;
  const name = monthName(month, today);
  const future = month > current;
  const withBudget = overview.budgets.filter((b) => b.budget !== null && b.budget > 0);
  const without = overview.budgets.filter((b) => !(b.budget !== null && b.budget > 0));
  const total = withBudget.reduce((acc, b) => acc + b.budget!, 0);
  const spent = withBudget.reduce((acc, b) => acc + b.spent, 0);
  const planned = withBudget.reduce((acc, b) => acc + b.planned, 0);
  const overCount = withBudget.filter((b) => b.spent > b.budget!).length;
  const caption = future ? `Previsto para ${name}` : month < current ? `Gasto em ${name} · mês fechado` : `Gasto em ${name} até hoje`;
  const go = (delta: number) => {
    setDir(delta);
    setMonth((m) => addMonths(m, delta));
  };

  const copyPrevious = async () => {
    const items = budgetsToCopy(
      overview.budgets.map((b) => b.category.id),
      month,
      data.budgets,
    );
    if (items.length === 0) return toast({ message: `${cap(name)} já está igual ao mês anterior` });
    try {
      const undo = await changeBudgets(items, month);
      toast({ message: `${items.length} ${items.length === 1 ? 'orçamento copiado' : 'orçamentos copiados'}`, actionLabel: 'Desfazer', onAction: () => void undo() });
    } catch (e) {
      console.warn('Falha ao copiar os orçamentos', e);
      toast({ message: `Não foi possível copiar: ${failureReason(e)}` });
    }
  };
  const menu: OverflowMenuItem[] = [
    { label: 'Copiar do mês anterior', icon: Repeat, onPress: () => void copyPrevious() },
    { label: 'Categorias', icon: Shapes, onPress: () => router.push('/financas/categorias') },
  ];

  return (
    <Screen
      header={<BackHeader title="Orçamentos" subtitle="Finanças" fallback="/financas" right={<OverflowMenu label="Mais opções de Orçamentos" items={menu} />} />}
      toolbar={<MonthPill label={cap(name)} onPrev={() => go(-1)} onNext={() => go(1)} />}
    >
      <MoneyFade>
        <MonthSlide id={month} direction={dir}>
          <Columns variant="side" sideFirst
 side={<Reveal>

            <View style={s.hero}>
              <Text variant="small" tone="tertiary">
                {caption}
              </Text>
              <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit>
                {money(future ? planned : spent)}
              </Text>
              <Text variant="small" tone="tertiary" numeric>
                {`de ${money(total)} orçados${planned && !future ? ` · ${money(planned)} ainda previstos` : ''}`}
              </Text>
              {total > 0 && (
                <View style={s.bar}>
                  <ProgressBar value={spent / total} planned={planned / total} tone={spent > total ? 'danger' : 'neutral'} thickness="md" label="Gasto do orçamento" />
                  <View style={s.legend}>
                    <Legend tone="neutral" label="Gasto" />
                    <Legend tone="planned" label="Previsto" />
                    <Legend tone="danger" label="Passou do limite" />
                  </View>
                </View>
              )}
            </View>

            </Reveal>}
>
<Reveal>
<Block>
              <SectionHeader title="Por categoria" meta={withBudget.length ? (overCount ? `${overCount} passou do limite` : 'tudo dentro') : undefined} />
              {withBudget.length === 0 ? (
                <Card>
                  <Text tone="tertiary" style={s.center}>
                    Nenhuma categoria com orçamento. Use “Definir” abaixo.
                  </Text>
                </Card>
              ) : (
                <ListGroup>
                  {withBudget.map((b) => {
                    const limit = b.budget!;
                    const note = budgetNote({ spent: b.spent, planned: b.planned, limit }, money);
                    return (
                      <BudgetRow
                        key={b.category.id}
                        icon={categoryIcon(b.category.icon)}
                        hue={categoryHue(b.category.color)}
                        name={b.category.name}
                        spent={money(b.spent)}
                        of={money(limit)}
                        over={b.spent > limit}
                        spentRatio={b.spent / limit}
                        plannedRatio={b.planned / limit}
                        note={note.text}
                        noteTone={note.tone}
                        onPress={() => setEditing(b)}
                      />
                    );
                  })}
                </ListGroup>
              )}
            </Block>

            {without.length > 0 && (
              <Block>
                <SectionHeader title="Sem orçamento" />
                <ListGroup>
                  {without.map((b) => (
                    <FinanceRow
                      key={b.category.id}
                      icon={categoryIcon(b.category.icon)}
                      hue={categoryHue(b.category.color)}
                      title={b.category.name}
                      meta={b.spent ? `${money(b.spent)} gastos no mês` : 'Nada gasto no mês'}
                      action={{ label: 'Definir', onPress: () => setLimitFor({ category: b.category, current: null }) }}
                    />
                  ))}
                </ListGroup>
              </Block>
            )}
            <InfoNote>Compras no cartão contam no mês em que a fatura vence. Pagamento de fatura não entra no orçamento.</InfoNote>
          </Reveal>
</Columns>
        </MonthSlide>
      </MoneyFade>

      <ActionSheetList
        visible={!!editing}
        title={editing?.category.name ?? ''}
        subtitle={editing ? `${money(editing.spent)} de ${money(editing.budget ?? 0)} em ${name}` : undefined}
        actions={
          editing
            ? [
                { label: 'Mudar limite', icon: Pencil, onPress: () => (setEditing(null), setLimitFor({ category: editing.category, current: editing.budget })) },
                {
                  label: 'Ver gráfico',
                  icon: ChartColumn,
                  onPress: () => (setEditing(null), router.push({ pathname: '/financas/grafico/[categoria]', params: { categoria: editing.category.id } })),
                },
              ]
            : []
        }
        onClose={() => setEditing(null)}
      />
      <BudgetLimitSheet category={limitFor?.category ?? null} current={limitFor?.current ?? null} month={month} onClose={() => setLimitFor(null)} />
    </Screen>
  );
}

function Legend({ tone, label }: { tone: 'neutral' | 'planned' | 'danger'; label: string }) {
  const s = useStyles();
  return (
    <View style={s.legendItem}>
      <View style={[s.dot, tone === 'neutral' ? s.dotNeutral : tone === 'planned' ? s.dotPlanned : s.dotDanger]} />
      <Text variant="micro" tone="tertiary">
        {label}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[1.5] },
  bar: { gap: t.space[2.5], marginTop: t.space[2] },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  dot: { width: t.size.legendDot, height: t.size.legendDot, borderRadius: t.radius.full },
  dotNeutral: { backgroundColor: t.colors.textSecondary },
  dotPlanned: { backgroundColor: t.colors.planned },
  dotDanger: { backgroundColor: t.colors.dangerStrong },
  center: { textAlign: 'center' },
}));
