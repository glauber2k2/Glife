// Lançamentos (protótipo v2, `is.lancamentos`): a linha do tempo do mês. "Lançados" por dia, o marcador de hoje e
// "Previstos até …" por dia. Abre rolada em hoje; quando o marcador sai da tela, o botão "Hoje" aparece apontando
// para ele.
import {
  addMonths,
  invoiceDues,
  lastDayOf,
  monthOf,
  plannedItems,
  type PlannedItem,
  type Transaction,
  monthOverview,
} from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDown, ArrowUp, Eye, EyeOff, List, Plus, Repeat, type LucideIcon } from 'lucide-react-native';
import { useMemo, useRef, useState } from 'react';
import { View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, Card, ListGroup, OverflowMenu, Screen, Text, makeStyles, useTheme, type OverflowMenuItem, type TextTone, Block, Chip, Columns, ProgressBar, SectionHeader, useFrame } from '@/shared/ui';

import { categoryHue, categoryIcon, TRANSFER_ICON } from '../components/categories';
import { dm, monthName, todayIso, weekday } from '../components/format';
import { FinanceRow, type RowTag, type RowValueTone, MonthPill, StatPair } from '../components/kit';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { useFinance } from '../hooks/FinanceData';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { buildTimeline, inOut, monthEntries, type TimelineBlock, type TimelineEntry } from '../view/timeline';

/** O que cada linha precisa, já resolvido (lançado, previsto ou fatura a vencer). */
interface Row {
  icon: LucideIcon;
  hue?: number;
  title: string;
  meta: string;
  tag: RowTag | null;
  open: () => void;
}

const capitalize = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const dayTitle = (d: string) => `${capitalize(weekday(d))}, ${dm(d)}`;
/** Espaço acima do marcador ao abrir (o marcador não cola no cabeçalho). */
const MARK_OFFSET = 96;
const CATEGORIES_SHOWN = 6;
type Filter = 'all' | 'expense' | 'income' | 'transfer';
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Receitas' },
  { value: 'transfer', label: 'Transferências' },
];

export function TimelineScreen() {
  const { money, signed, toneOf, hidden } = useMoneyFormat();
  const { wide } = useFrame();
  const { toggle } = useMoneyVisibility();
  const s = useStyles();
  const t = useTheme();
  const today = todayIso();
  const params = useLocalSearchParams<{ mes?: string }>();
  const month = params.mes && /^\d{4}-\d{2}$/.test(params.mes) ? params.mes : monthOf(today);
  const monthEnd = lastDayOf(month);
  const { data } = useFinance();
  const occurrences = useOccurrences(lastDayOf(addMonths(month, 1)));

  const scroller = useRef<KeyboardAwareScrollViewRef>(null);
  const listY = useRef(0);
  const markY = useRef<number | null>(null);
  const scrolled = useRef(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [entryOpen, setEntryOpen] = useState(false);
  const [toToday, setToToday] = useState<-1 | 0 | 1>(0);

  const model = useMemo(() => {
    if (!data) return null;
    const accounts = new Map(data.accounts.map((a) => [a.id, a.name]));
    const categories = new Map(data.categories.map((c) => [c.id, c]));
    const visual = (categoryId: string | null) => {
      const c = categoryId ? categories.get(categoryId) : undefined;
      return { icon: c ? categoryIcon(c.icon) : TRANSFER_ICON, hue: c ? categoryHue(c.color) : undefined, name: c?.name ?? 'Transferência' };
    };
    const toAccount = (id: string) => () => router.push({ pathname: '/financas/conta/[id]', params: { id } });
    const fromTx = (x: Transaction): Row => {
      const v = visual(x.type === 'transfer' ? null : x.category_id);
      const where = x.type === 'transfer' ? `${accounts.get(x.account_id) ?? ''} → ${accounts.get(x.to_account_id ?? '') ?? ''}` : (accounts.get(x.account_id) ?? '');
      return { icon: v.icon, hue: v.hue, title: x.description || v.name, meta: `${x.type === 'transfer' ? 'Transferência' : v.name} · ${where}`, tag: null, open: toAccount(x.account_id) };
    };
    const fromPlanned = (x: PlannedItem): Row => {
      const v = visual(x.type === 'transfer' ? null : x.category_id);
      return { icon: v.icon, hue: v.hue, title: x.description || v.name, meta: `${x.type === 'transfer' ? 'Transferência' : v.name} · ${accounts.get(x.account_id) ?? ''}`, tag: { label: 'Previsto', tone: 'neutral' }, open: toAccount(x.account_id) };
    };

    const all = monthEntries({ month, transactions: data.transactions, planned: plannedItems(data.transactions, occurrences) });
    const keep = (e: TimelineEntry) => filter === 'all' || (filter === 'transfer' ? e.transfer : !e.transfer && (filter === 'income' ? e.cents > 0 : e.cents < 0));
    const raw = { done: all.done.filter(keep), planned: all.planned.filter(keep) };
    const flow = inOut(all.done);
    const done: TimelineEntry<Row>[] = raw.done.map((e) => ({ ...e, ref: fromTx(e.ref) }));
    const planned: TimelineEntry<Row>[] = raw.planned.map((e) => ({ ...e, ref: fromPlanned(e.ref) }));
    // Faturas que vencem no mês: saem da conta que paga (transferência para o cartão; não conta como gasto).
    for (const due of invoiceDues(data, occurrences, today, `${month}-01`, monthEnd)) {
      if (filter !== 'all' && filter !== 'transfer') break;
      if (due.remaining <= 0 || due.dueDate.slice(0, 7) !== month) continue;
      planned.push({
        id: `${due.cardId}|${due.invoiceMonth}`,
        date: due.dueDate,
        cents: -due.remaining,
        transfer: true,
        ref: {
          icon: TRANSFER_ICON,
          title: `Fatura ${accounts.get(due.cardId) ?? ''}`,
          meta: `Fatura${due.payerId ? ` · paga pela ${accounts.get(due.payerId) ?? ''}` : ''}`,
          tag: { label: 'Previsto', tone: 'neutral' },
          open: () => router.push({ pathname: '/financas/fatura/[id]', params: { id: due.cardId, mes: due.invoiceMonth } }),
        },
      });
    }
    let blocks = buildTimeline({ done, planned, today, monthEnd });
    const current = month === monthOf(today);
    // Mês passado: só lançados. Mês à frente: só previstos.
    if (!current && month < monthOf(today)) blocks = blocks.filter((b) => b.kind === 'day' || (b.kind === 'label' && !b.planned));
    if (!current && month > monthOf(today)) blocks = blocks.filter((b) => (b.kind === 'day' && b.planned) || (b.kind === 'label' && b.planned));
    const plannedCount = planned.filter((x) => x.date > today).length;
    return { blocks, flow, doneCount: done.length, plannedCount, current };
  }, [data, occurrences, month, monthEnd, today, filter]);
  const budgets = useMemo(() => (data ? monthOverview(data, occurrences, today, month).budgets.filter((b) => b.spent > 0).sort((a, b) => b.spent - a.spent).slice(0, CATEGORIES_SHOWN) : []), [data, occurrences, today, month]);
  const goMonth = (delta: number) => {
    markY.current = null;
    setToToday(0);
    router.setParams({ mes: addMonths(month, delta) });
  };

  const scrollToToday = (animated: boolean) => {
    if (markY.current === null) return;
    scroller.current?.scrollTo({ y: Math.max(0, listY.current + markY.current - MARK_OFFSET), animated });
  };
  const onMarkLayout = (e: LayoutChangeEvent) => {
    markY.current = e.nativeEvent.layout.y;
    if (!scrolled.current) {
      scrolled.current = true;
      requestAnimationFrame(() => scrollToToday(false));
    }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (markY.current === null) return;
    const { contentOffset, layoutMeasurement } = e.nativeEvent;
    const y = listY.current + markY.current;
    const next = y + t.space[8] < contentOffset.y ? -1 : y > contentOffset.y + layoutMeasurement.height - t.space[12] * 2 ? 1 : 0;
    if (next !== toToday) setToToday(next);
  };
  const todayButton = useAnimatedStyle(() => ({ opacity: withTiming(toToday ? 1 : 0, { duration: t.motion.standard }) }));

  const menu: OverflowMenuItem[] = [
    { label: 'Contas e cartões', icon: List, onPress: () => router.push('/financas/contas') },
    { label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggle },
    { label: 'Recorrentes', icon: Repeat, onPress: () => router.push('/financas/recorrentes') },
  ];
  const subtitle = model ? `${capitalize(monthName(month, today))} · ${model.doneCount} lançados, ${model.plannedCount} previstos` : undefined;

  return (
    <Screen
      header={<BackHeader title="Lançamentos" subtitle={subtitle} fallback="/financas" right={<><OverflowMenu label="Mais opções de Lançamentos" items={menu} />{wide && <Button label="Novo lançamento" icon={Plus} variant="secondary" size="compact" selfAlign="center" onPress={() => setEntryOpen(true)} />}</>} />}
      toolbar={<MonthPill label={`${capitalize(monthName(month, `${month}-01`))} ${month.slice(0, 4)}`} onPrev={() => goMonth(-1)} onNext={() => goMonth(1)} />}
      scrollRef={scroller}
      onScroll={onScroll}
      gap={t.space[2.5]}
      footer={
        model?.current ? (
          <Animated.View style={[s.todayWrap, todayButton]} pointerEvents={toToday ? 'auto' : 'none'}>
            <Button label="Hoje" icon={toToday < 0 ? ArrowUp : ArrowDown} size="compact" selfAlign="center" onPress={() => scrollToToday(true)} />
          </Animated.View>
        ) : undefined
      }
    >
      {model && (
        <MoneyFade>
<Columns
            hug
            follow
            side={
              wide && (
                <>
                  <StatPair
                    items={[
                      { label: 'Entrou', dot: 'positive', value: money(model.flow.inflow), valueTone: toneOf('success', 'primary') },
                      { label: 'Saiu', dot: 'neutral', value: money(model.flow.outflow) },
                    ]}
                  />
                  {model.flow.inflow > 0 && (
                    <View style={s.share}>
                      <ProgressBar value={Math.min(1, model.flow.outflow / model.flow.inflow)} tone="neutral" thickness="budget" label="Quanto do que entrou já saiu" />
                      <Text variant="caption" tone="tertiary" numeric>{`${Math.round((model.flow.outflow / model.flow.inflow) * 100)}% do que entrou já saiu`}</Text>
                    </View>
                  )}
                  {budgets.length > 0 && (
                    <Block>
                      <SectionHeader title="Por categoria" actionLabel="Gráficos" onAction={() => router.push({ pathname: '/financas/graficos', params: { modo: 'month', mes: month } })} />
                      <ListGroup>
                        {budgets.map((b) => {
                          const limit = b.budget ?? 0;
                          return (
                            <FinanceRow
                              key={b.category.id}
                              icon={categoryIcon(b.category.icon)}
                              hue={categoryHue(b.category.color)}
                              title={b.category.name}
                              meta={limit > 0 ? `de ${money(limit)}` : 'sem orçamento'}
                              value={money(b.spent)}
                              valueTone={limit > 0 && b.spent > limit ? toneOf('danger', 'default') : 'default'}
                              onPress={() => router.push({ pathname: '/financas/grafico/[categoria]', params: { categoria: b.category.id } })}
                            />
                          );
                        })}
                      </ListGroup>
                    </Block>
                  )}
                </>
              )
            }
          >
            <View style={s.filters}>
              {FILTERS.map((f) => (
                <Chip key={f.value} size="sm" label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
              ))}
            </View>
          <View style={s.list} onLayout={(e) => (listY.current = e.nativeEvent.layout.y)}>
            {model.blocks.map((b, i) => (
              <TimelineItem key={blockKey(b, i)} b={b} today={today} signed={signed} toneOf={toneOf} onMarkLayout={onMarkLayout} />
            ))}
          </View>
</Columns>
        </MoneyFade>
      )}
      <NewEntrySheet visible={entryOpen} onClose={() => setEntryOpen(false)} today={today} />
    </Screen>
  );
}

const blockKey = (b: TimelineBlock<Row>, i: number) => (b.kind === 'day' ? `d${b.date}${b.planned ? 'p' : ''}` : `${b.kind}${i}`);

function TimelineItem({
  b,
  today,
  signed,
  toneOf,
  onMarkLayout,
}: {
  b: TimelineBlock<Row>;
  today: string;
  signed: (c: number) => string;
  toneOf: <T>(tone: T, neutral: T) => T;
  onMarkLayout: (e: LayoutChangeEvent) => void;
}) {
  const s = useStyles();
  if (b.kind === 'label') {
    const sumTone: TextTone = b.sum && b.sum > 0 ? toneOf<TextTone>('success', 'primary') : 'primary';
    return (
      <View style={[s.label, b.planned && s.labelPlanned]}>
        <View style={[s.dot, b.planned ? s.dotPlanned : s.dotDone]} />
        <Text variant="label" tone="tertiary" style={s.grow} numberOfLines={1}>
          {b.label}
        </Text>
        {!!b.sum && (
          <Text variant="chip" tone={sumTone} numeric style={s.bold}>
            {signed(b.sum)}
          </Text>
        )}
      </View>
    );
  }
  if (b.kind === 'today') {
    return (
      <View style={s.today} onLayout={onMarkLayout}>
        <View style={s.todayPill}>
          <Text variant="chip" tone="onAccent" style={s.bold}>{`Hoje · ${weekday(b.date)}, ${dm(b.date)}`}</Text>
        </View>
        <View style={s.todayLine} />
      </View>
    );
  }
  if (b.kind === 'empty') {
    return (
      <Card padding="sm">
        <Text tone="tertiary" style={s.center}>
          Nada lançado hoje ainda
        </Text>
      </Card>
    );
  }
  const valueTone: RowValueTone = b.planned ? 'planned' : 'default';
  return (
    <View style={s.day}>
      <View style={s.dayHead}>
        <Text variant="dayTitle" style={s.grow} numberOfLines={1}>
          {b.date === 'today' ? 'Lançado hoje' : b.date === today ? 'Hoje' : dayTitle(b.date)}
        </Text>
        {b.sum !== 0 && (
          <Text variant="chip" tone="tertiary" numeric>
            {signed(b.sum)}
          </Text>
        )}
      </View>
      <ListGroup>
        {b.entries.map((e) => (
          <FinanceRow
            key={e.id}
            icon={e.ref.icon}
            hue={e.ref.hue}
            title={e.ref.title}
            tag={e.ref.tag}
            meta={e.ref.meta}
            value={signed(e.cents)}
            valueTone={!b.planned && e.cents > 0 && !e.transfer ? toneOf<RowValueTone>('positive', 'default') : valueTone}
            onPress={e.ref.open}
          />
        ))}
      </ListGroup>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  share: { gap: t.space[2] },
  list: { gap: t.space[2.5] },
  grow: { flex: 1, minWidth: 0 },
  bold: { fontFamily: t.type.pillLabel.font },
  center: { textAlign: 'center' },
  label: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingHorizontal: t.space[1], paddingBottom: t.space[0.5] },
  labelPlanned: { paddingTop: t.space[3.5] },
  dot: { width: t.size.legendDot, height: t.size.legendDot, borderRadius: t.radius.full },
  dotDone: { backgroundColor: t.colors.textSecondary },
  dotPlanned: { backgroundColor: t.colors.accent },
  today: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], paddingTop: t.space[3.5], paddingBottom: t.space[0.5] },
  todayPill: {
    height: t.size.tagMedium + t.space[1],
    paddingHorizontal: t.space[3.5],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    justifyContent: 'center',
  },
  todayLine: { flex: 1, height: t.hairline * 2, borderRadius: t.radius.full, backgroundColor: t.colors.accentSoft },
  day: { gap: t.space[2], paddingTop: t.space[1.5] },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingHorizontal: t.space[1] },
  todayWrap: { alignItems: 'center' },
}));
