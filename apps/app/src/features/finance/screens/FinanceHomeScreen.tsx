// Início de Finanças (protótipo v2, `is.home`): mês em pílula, saldo, Entradas · Saídas (abre Lançamentos), fila do
// banco, a confirmar, previstos do mês (meses à frente), cartões, orçamento e contas. O "…" do cabeçalho leva ao
// resto do módulo; o rodapé é sempre "Novo lançamento".
import {
  accountBalance,
  addDays,
  addMonths,
  isInvoiceDue,
  lastDayOf,
  monthOf,
  monthOverview,
  plannedItems,
  type CardOverview,
  type PlannedItem,
} from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ChartColumn,
  ChartPie,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  Search,
  Shapes,
  ShoppingCart,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  User,
  Check,
  CreditCard,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, Card, EmptyState, ListGroup, OverflowMenu, Reveal, Screen, SectionHeader, Text, useToast, type OverflowMenuItem, Block, Columns, useFrame, IconButton, useTheme } from '@/shared/ui';

import { BankReviewBlock } from '../components/BankReviewBlock';
import { ACCOUNT_KIND_LABEL, accountIcon, categoryHue, categoryIcon, TRANSFER_ICON } from '../components/categories';
import { dm, monthName, todayIso, weekday } from '../components/format';
import {
  ActionSheetList,
  BudgetRow,
  CardInvoiceBlock,
  FinanceRow,
  HeroBalance,
  MonthPill,
  PendingRow,
  StatPair,
  useCountedMoney,
  type SheetAction,
} from '../components/kit';
import { MoneyEyeButton } from '../components/MoneyEyeButton';
import { INVOICE_STATUS } from '../components/status';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { ConfirmSheet } from '../components/sheets';
import { MonthSlide } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { invoiceTitle, useAvailableFor, useOccurrences, usePayInvoice, usePlannedActions } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { budgetNote, frequencyText } from '../view/planning';
import { homeSummary, inOut, monthEntries } from '../view/timeline';

const MAX_AHEAD = 12;
const BUDGETS_SHOWN = 4;
const NEXT_SHOWN = 6;
const capitalize = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);
const signedOf = (p: Pick<PlannedItem, 'type' | 'amount_cents'>) => (p.type === 'income' ? p.amount_cents : p.type === 'expense' ? -p.amount_cents : 0);

export function FinanceHomeScreen() {
  const { money, signed, balance, toneOf } = useMoneyFormat();
  const { wide } = useFrame();
  const t = useTheme();
  const toast = useToast();
  const today = todayIso();
  const { data } = useFinance();
  const { deleteTransactions } = useFinanceActions();
  const [offset, setOffset] = useState(0);
  const [dir, setDir] = useState(1);
  const month = addMonths(monthOf(today), offset);
  const occurrences = useOccurrences(lastDayOf(addMonths(month, 1)));
  const overview = useMemo(() => (data ? monthOverview(data, occurrences, today, month) : null), [data, occurrences, today, month]);
  const entries = useMemo(
    () => (data ? monthEntries({ month, transactions: data.transactions, planned: plannedItems(data.transactions, occurrences) }) : null),
    [data, occurrences, month],
  );

  // `?novo=1` (folha Criar → Gasto) abre o Novo lançamento direto.
  const params = useLocalSearchParams<{ novo?: string }>();
  const [entryOpen, setEntryOpen] = useState(false);
  const [seenNovo, setSeenNovo] = useState<string | undefined>(undefined);
  if (params.novo !== seenNovo) {
    setSeenNovo(params.novo);
    if (params.novo === '1') setEntryOpen(true);
  }
  // Tira o pedido do endereço: voltar a Finanças depois não reabre a folha.
  useEffect(() => {
    if (params.novo === '1') router.setParams({ novo: undefined });
  }, [params.novo]);

  const { hidden, toggle: toggleHidden } = useMoneyVisibility();
  const [actionsFor, setActionsFor] = useState<PlannedItem | null>(null);
  const [fixing, setFixing] = useState<PlannedItem | null>(null);
  const [fixingOther, setFixingOther] = useState(false);
  const planned = usePlannedActions(today);
  const availableFor = useAvailableFor();
  const pay = usePayInvoice(today);

  const isNow = offset === 0;
  const heroValue = useCountedMoney(isNow ? (overview?.balanceToday ?? 0) : (overview?.expected ?? 0), balance);

  const menuItems: OverflowMenuItem[] = [
    { label: 'Buscar em Finanças', icon: Search, onPress: () => router.push('/busca') },
    { label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggleHidden },
    { label: 'Contas e cartões', icon: Landmark, onPress: () => router.push('/financas/contas'), separated: true },
    { label: 'Recorrentes', icon: Repeat, onPress: () => router.push('/financas/recorrentes') },
    { label: 'Orçamentos', icon: ChartPie, onPress: () => router.push({ pathname: '/financas/orcamentos', params: { mes: month } }) },
    { label: 'Gráficos', icon: ChartColumn, onPress: () => router.push({ pathname: '/financas/graficos', params: { modo: '6m', de: 'Finanças' } }) },
    { label: 'Caixinhas', icon: PiggyBank, onPress: () => router.push('/financas/caixinhas') },
    { label: 'Compras', icon: ShoppingCart, onPress: () => router.push('/financas/compras') },
    { label: 'Investimentos', icon: TrendingUp, onPress: () => router.push('/financas/investimentos') },
    { label: 'Categorias', icon: Shapes, onPress: () => router.push('/financas/categorias'), separated: true },
    { label: 'Revisar do banco', icon: RefreshCw, onPress: () => router.push('/financas/revisar') },
    { label: 'Ajustes de Finanças', icon: SlidersHorizontal, onPress: () => router.push('/financas/ajustes'), separated: true },
  ];
  const header = <BackHeader title="Finanças" subtitle="Início" backLabel="Início" fallback="/" right={<>{wide && <MoneyEyeButton />}<OverflowMenu label="Mais opções de Finanças" items={menuItems} /></>} />;

  if (!data || !overview || !entries) return <Screen header={header}>{null}</Screen>;

  const accountsById = new Map(data.accounts.map((a) => [a.id, a]));
  const categoriesById = new Map(data.categories.map((c) => [c.id, c]));
  const accountName = (id: string) => accountsById.get(id)?.name ?? '';
  const hasAccounts = data.accounts.some((a) => !a.archived);
  const banks = data.accounts.filter((a) => a.kind !== 'credit_card' && !a.archived && !a.is_reserve);
  const hasReserves = data.accounts.some((a) => a.is_reserve && !a.archived);
  const name = monthName(month, today);
  const visualOf = (categoryId: string | null) => {
    const c = categoryId ? categoriesById.get(categoryId) : undefined;
    return { icon: c ? categoryIcon(c.icon) : TRANSFER_ICON, hue: c ? categoryHue(c.color) : undefined };
  };

  // Números do mês: no atual, o lançado mais o que ainda vem; à frente, só previstos.
  const summary = homeSummary({ done: entries.done, planned: entries.planned, today });
  const doneFlow = inOut(entries.done);
  const futureFlow = inOut(entries.planned.filter((x) => x.date > today));
  const allPlannedFlow = inOut(entries.planned);
  const nextWhen = (d: string) => (d === addDays(today, 1) ? 'amanhã' : `${weekday(d)}, ${dm(d)}`);

  // Telas largas: faturas a pagar, o que falta confirmar e os próximos previstos numa lista só.
  const bills = overview.cards.filter((c) => c.summary.remaining > 0 && c.summary.status !== 'open' && c.summary.status !== 'paid');
  const later = overview.upcoming.filter((x): x is PlannedItem => !isInvoiceDue(x)).slice(0, NEXT_SHOWN);
  const boxes = data.accounts.filter((a) => a.is_reserve && !a.archived).reduce((sum, a) => sum + accountBalance(a, data.transactions, data.flows), 0);

  const goMonth = (delta: number) => {
    const next = offset + delta;
    if (next < 0 || next > MAX_AHEAD) return;
    setDir(delta);
    setOffset(next);
  };

  const doConfirm = async (item: PlannedItem) => {
    // Sem saldo: em vez de confirmar direto, abre a folha com o aviso e "Confirmar mesmo assim".
    const available = availableFor(item);
    if (available !== null && item.amount_cents > available) {
      setFixingOther(false);
      setFixing(item);
      return;
    }
    await planned.confirm(item);
  };
  const deletePlanned = async (item: PlannedItem) => {
    setActionsFor(null);
    if (!item.transactionId) return;
    try {
      const undo = await deleteTransactions([item.transactionId]);
      toast({ message: 'Previsto excluído', actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) });
    } catch (e) {
      console.warn('Falha ao excluir o previsto', e);
      toast({ message: 'Não foi possível excluir o previsto.' });
    }
  };
  const rowActions = (item: PlannedItem): SheetAction[] => [
    { label: 'Corrigir valor', icon: Pencil, onPress: () => (setActionsFor(null), setFixingOther(false), setFixing(item)) },
    { label: 'Pular este mês', icon: RotateCcw, onPress: () => (setActionsFor(null), void planned.skip(item)) },
    ...(item.type === 'expense' && availableFor(item) !== null
      ? [{ label: 'Outra pessoa pagou', icon: User, onPress: () => (setActionsFor(null), setFixingOther(true), setFixing(item)) }]
      : []),
    ...(item.recurrenceId
      ? [{ label: 'Editar recorrência', icon: Repeat, onPress: () => (setActionsFor(null), router.push({ pathname: '/financas/recorrente/[id]', params: { id: item.recurrenceId! } })) }]
      : []),
    // Ocorrência de recorrência não se exclui sozinha (voltaria no mês seguinte): para ela há "Pular este mês".
    ...(item.transactionId && !item.recurrenceId ? [{ label: 'Excluir este previsto', icon: Trash2, destructive: true, onPress: () => void deletePlanned(item) }] : []),
  ];

  const ruleLabel = (p: PlannedItem) => {
    const rule = p.recurrenceId ? data.rules.find((r) => r.id === p.recurrenceId) : undefined;
    return rule ? frequencyText(rule.frequency, rule.interval_count) : undefined;
  };
  const budgets = overview.budgets.filter((b) => b.budget !== null && b.budget > 0);

  return (
    <Screen
      header={header}
      toolbar={
        hasAccounts ? (
          <MonthPill
            label={`${capitalize(monthName(month, month + '-01'))} ${month.slice(0, 4)}`}
            onPrev={offset > 0 ? () => goMonth(-1) : undefined}
            onNext={offset < MAX_AHEAD ? () => goMonth(1) : undefined}
          />
        ) : undefined
      }
      footer={hasAccounts ? <Button label="Novo lançamento" icon={Plus} haptic fullWidth onPress={() => setEntryOpen(true)} /> : undefined}
    >
      {!hasAccounts ? (
        <EmptyState
          title="Comece por uma conta"
          message="Adicione a conta corrente ou o cartão que você mais usa. Com ela eu mostro saldo, previsão e orçamento."
          actionLabel="Adicionar conta"
          mood="feliz"
          onAction={() => router.push('/financas/nova-conta')}
        />
      ) : (
        <MoneyFade>
          <MonthSlide id={month} direction={dir}>
            <Columns
              side={
                <Reveal>
              {wide && (
<Block>
<SectionHeader title="Contas e cartões" actionLabel="Gerenciar" onAction={() => router.push('/financas/contas')} />
<ListGroup>
{banks.map((a) => {
const value = accountBalance(a, data.transactions, data.flows);
return <FinanceRow key={a.id} icon={accountIcon(a.kind)} title={a.name} value={balance(value)} valueTone={toneOf(value < 0 ? 'danger' : 'default', 'default')} onPress={() => router.push({ pathname: '/financas/conta/[id]', params: { id: a.id } })} />;
})}
{overview.cards.map((c) => (
<FinanceRow key={c.card.id} icon={CreditCard} title={c.card.name} meta={`Fatura ${INVOICE_STATUS[c.summary.status].label.toLowerCase()}`} value={signed(-(c.summary.status === 'open' ? c.summary.total : c.summary.remaining))} onPress={() => router.push({ pathname: '/financas/fatura/[id]', params: { id: c.card.id, mes: c.invoiceMonth } })} />
))}
{hasReserves && <FinanceRow icon={PiggyBank} title="Caixinhas" value={balance(boxes)} onPress={() => router.push('/financas/caixinhas')} />}
</ListGroup>
</Block>
)}
              {!wide && overview.cards.length > 0 && (
                <Block>
                  <SectionHeader title="Cartões" actionLabel="Todos" onAction={() => router.push('/financas/contas')} />
                  {overview.cards.map((c) => (
                    <CardBlock key={c.card.id} c={c} used={Math.max(0, accountBalance(c.card, data.transactions, data.flows))} onPay={() => pay.open(c.card.id, c.invoiceMonth)} />
                  ))}
                </Block>
              )}

              <Block>
                <SectionHeader title={`Orçamento de ${name}`} actionLabel="Orçamentos" onAction={() => router.push({ pathname: '/financas/orcamentos', params: { mes: month } })} />
                {budgets.length === 0 ? (
                  <Card>
                    <Text tone="tertiary">Nenhum orçamento definido para {name}.</Text>
                  </Card>
                ) : (
                  <ListGroup>
                    {budgets.slice(0, BUDGETS_SHOWN).map((b) => {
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
                          onPress={() => router.push({ pathname: '/financas/grafico/[categoria]', params: { categoria: b.category.id } })}
                        />
                      );
                    })}
                  </ListGroup>
                )}
              </Block>

              {!wide && (<Block>
                <SectionHeader title="Contas" meta={`${balance(overview.balanceToday)} no total`} actionLabel="Gerenciar" onAction={() => router.push('/financas/contas')} />
                <ListGroup>
                  {banks.map((a) => {
                    const value = accountBalance(a, data.transactions, data.flows);
                    return (
                      <FinanceRow
                        key={a.id}
                        icon={accountIcon(a.kind)}
                        title={a.name}
                        meta={ACCOUNT_KIND_LABEL[a.kind]}
                        value={balance(value)}
                        valueTone={toneOf(value < 0 ? 'danger' : 'default', 'default')}
                        chevron
                        onPress={() => router.push({ pathname: '/financas/conta/[id]', params: { id: a.id } })}
                      />
                    );
                  })}
                </ListGroup>
              </Block>)}
                </Reveal>
              }
            >
              <Reveal>
              <HeroBalance
                label={isNow ? (hasReserves ? 'Saldo disponível hoje' : 'Saldo hoje') : `Saldo esperado em ${dm(overview.endDate)}`}
                value={heroValue}
                caption={isNow ? `Esperado em ${dm(overview.endDate)} · ${balance(overview.expected)}` : `Hoje · ${balance(overview.balanceToday)}`}
              />

              {isNow ? (
                <StatPair
                  accessibilityLabel="Ver lançamentos do mês"
                  onPress={() => router.push('/financas/lancamentos')}
                  items={[
                    { label: 'Entradas', dot: 'positive', value: money(doneFlow.inflow), valueTone: toneOf('success', 'primary'), sub: `+ ${money(futureFlow.inflow)} previstos` },
                    { label: 'Saídas', dot: 'neutral', value: money(doneFlow.outflow), sub: `+ ${money(futureFlow.outflow)} previstos` },
                  ]}
                  footer={
                    summary.next
                      ? { lead: 'Próximo:', text: `${summary.next.ref.description || 'Previsto'} · ${nextWhen(summary.next.date)}`, value: signed(summary.next.cents) }
                      : { lead: 'Próximo:', text: 'Nada previsto' }
                  }
                />
              ) : (
                <StatPair
                  items={[
                    { label: 'Entradas', dot: 'positive', value: money(allPlannedFlow.inflow), valueTone: toneOf('success', 'primary'), sub: 'tudo previsto' },
                    { label: 'Saídas', dot: 'neutral', value: money(allPlannedFlow.outflow), sub: 'sem as faturas' },
                  ]}
                />
              )}

              {isNow && <BankReviewBlock />}

              {isNow && !wide && overview.toConfirm.length > 0 && (
                <Block>
                  <SectionHeader title="A confirmar" meta={`${overview.toConfirm.length} ${overview.toConfirm.length === 1 ? 'item' : 'itens'}`} />
                  <ListGroup>
                    {overview.toConfirm.map((item) => {
                      const late = item.date < today;
                      const v = signedOf(item);
                      return (
                        <PendingRow
                          key={item.key}
                          {...visualOf(item.category_id)}
                          title={item.description || 'Previsto'}
                          meta={`${late ? `Venceu ${dm(item.date)}` : 'Previsto para hoje'} · ${accountName(item.account_id)}`}
                          value={signed(v)}
                          valueTone={toneOf(v > 0 ? 'success' : 'primary', 'primary')}
                          tag={late ? { label: 'Atrasado', tone: 'danger' } : { label: 'Hoje', tone: 'tonal' }}
                          onConfirm={() => void doConfirm(item)}
                          onMore={() => setActionsFor(item)}
                        />
                      );
                    })}
                  </ListGroup>
                </Block>
              )}

              {wide && isNow && (bills.length > 0 || overview.toConfirm.length > 0 || later.length > 0) && (
<Block>
<SectionHeader title="Próximos pagamentos" actionLabel="Lançamentos" onAction={() => router.push('/financas/lancamentos')} />
<ListGroup>
{bills.map((c) => (
<FinanceRow key={c.card.id} icon={CreditCard} title={`Fatura ${c.card.name}`} tag={c.summary.status === 'overdue' ? { label: 'Atrasada', tone: 'danger' } : null} meta={`${c.summary.dueDate < today ? 'Venceu' : 'Vence'} em ${dm(c.summary.dueDate)}`} value={signed(-c.summary.remaining)} trailing={<IconButton icon={Check} label={`Pagar a fatura de ${c.card.name}`} variant="ghost" size={t.size.iconButtonSmall} onPress={() => pay.open(c.card.id, c.invoiceMonth)} />} onPress={() => router.push({ pathname: '/financas/fatura/[id]', params: { id: c.card.id, mes: c.invoiceMonth } })} />
))}
{overview.toConfirm.map((item) => {
const late = item.date < today;
return (
<FinanceRow key={item.key} {...visualOf(item.category_id)} title={item.description || 'Previsto'} tag={late ? { label: 'Atrasado', tone: 'danger' } : { label: 'Hoje', tone: 'tonal' }} meta={late ? `Venceu ${dm(item.date)}` : accountName(item.account_id)} value={signed(signedOf(item))} valueTone={signedOf(item) > 0 ? toneOf('positive', 'default') : 'default'} trailing={<IconButton icon={Check} label={`Confirmar ${item.description || 'previsto'}`} variant="ghost" size={t.size.iconButtonSmall} onPress={() => void doConfirm(item)} />} onPress={() => setActionsFor(item)} />
);
})}
{later.map((x) => (
<FinanceRow key={x.key} {...visualOf(x.category_id)} title={x.description || 'Previsto'} meta={`${dm(x.date)} · ${weekday(x.date)} · ${accountName(x.account_id)}`} value={signed(signedOf(x))} valueTone="planned" onPress={() => router.push({ pathname: '/financas/conta/[id]', params: { id: x.account_id } })} />
))}
</ListGroup>
</Block>
)}

              {!isNow && (
                <Block>
                  <SectionHeader
                    title={`Previstos de ${name}`}
                    meta={`${overview.upcoming.length} ${overview.upcoming.length === 1 ? 'item' : 'itens'}`}
                    actionLabel="Ver lançamentos"
                    onAction={() => router.push({ pathname: '/financas/lancamentos', params: { mes: month } })}
                  />
                  {overview.upcoming.length === 0 ? (
                    <Card>
                      <Text tone="tertiary">Nada previsto em {name}.</Text>
                    </Card>
                  ) : (
                    <ListGroup>
                      {overview.upcoming.map((x) => {
                        if (isInvoiceDue(x)) {
                          return (
                            <FinanceRow
                              key={`${x.cardId}|${x.invoiceMonth}`}
                              icon={TRANSFER_ICON}
                              title={`Fatura ${accountName(x.cardId)}`}
                              meta={`${dm(x.dueDate)} · ${weekday(x.dueDate)}${x.payerId ? ` · paga pela ${accountName(x.payerId)}` : ''}`}
                              value={signed(-x.remaining)}
                              valueTone="planned"
                              onPress={() => router.push({ pathname: '/financas/fatura/[id]', params: { id: x.cardId, mes: x.invoiceMonth } })}
                            />
                          );
                        }
                        return (
                          <FinanceRow
                            key={x.key}
                            {...visualOf(x.category_id)}
                            title={x.description || 'Previsto'}
                            meta={`${dm(x.date)} · ${weekday(x.date)} · ${accountName(x.account_id)}`}
                            value={signed(signedOf(x))}
                            valueTone="planned"
                            onPress={() => router.push({ pathname: '/financas/conta/[id]', params: { id: x.account_id } })}
                          />
                        );
                      })}
                    </ListGroup>
                  )}
                </Block>
              )}

              </Reveal>
            </Columns>
          </MonthSlide>
        </MoneyFade>
      )}

      <ActionSheetList
        visible={!!actionsFor}
        title={actionsFor ? actionsFor.description || 'Previsto' : ''}
        subtitle={actionsFor ? `${signed(signedOf(actionsFor))} · ${actionsFor.date < today ? `venceu ${dm(actionsFor.date)}` : 'hoje'}` : undefined}
        actions={actionsFor ? rowActions(actionsFor) : []}
        onClose={() => setActionsFor(null)}
      />
      <NewEntrySheet visible={entryOpen} onClose={() => setEntryOpen(false)} today={today} />
      <ConfirmSheet
        item={fixing}
        accountName={fixing ? accountName(fixing.account_id) : ''}
        recurringLabel={fixing ? ruleLabel(fixing) : undefined}
        {...(fixing ? visualOf(fixing.category_id) : {})}
        available={fixing ? availableFor(fixing) : null}
        startPaidByOther={fixingOther}
        onPaidByOther={(changes, who) => {
          const item = fixing!;
          setFixing(null);
          void planned.paidByOther(item, who, changes);
        }}
        today={today}
        onClose={() => setFixing(null)}
        onConfirm={(changes) => {
          const item = fixing!;
          setFixing(null);
          void planned.confirm(item, changes);
        }}
        onSkip={() => {
          const item = fixing!;
          setFixing(null);
          void planned.skip(item);
        }}
      />
      {pay.element}
    </Screen>
  );
}

/** Cartão de crédito do Início: o rótulo do valor segue a situação da fatura (protótipo v2). */
function CardBlock({ c, used, onPay }: { c: CardOverview; used: number; onPay: () => void }) {
  const { money } = useMoneyFormat();
  const { status, total, remaining, closingDate, dueDate } = c.summary;
  const caption = {
    open: `Até agora · fecha ${dm(closingDate)}`,
    closed: 'Total da fatura',
    overdue: 'Total da fatura',
    partial: `Restante de ${money(total)}`,
    paid: 'Paga',
  }[status];
  const value = status === 'open' || status === 'paid' ? total : remaining;
  const limit = c.card.credit_limit_cents;
  return (
    <CardInvoiceBlock
      name={c.card.name}
      meta={`${invoiceTitle(c.invoiceMonth)} · vence ${dm(dueDate)}`}
      status={status}
      caption={caption}
      value={money(value)}
      limit={limit !== null && limit > 0 ? { available: money(Math.max(0, limit - used)), total: money(limit), usedRatio: used / limit } : null}
      payLabel={remaining > 0 && status !== 'open' ? `Pagar ${money(remaining)}` : null}
      onPay={onPay}
      onPress={() => router.push({ pathname: '/financas/fatura/[id]', params: { id: c.card.id, mes: c.invoiceMonth } })}
    />
  );
}
