// Extrato de uma conta (protótipo v2, `is.extrato`): saldo de hoje e projetado no fim do mês, "Transferir" e
// "Ajustar saldo", busca, filtro por tipo e os dias do mais novo ao mais antigo (previstos no topo, hoje marcado),
// com o saldo ao fim de cada dia.
import { ADJUSTMENT_DESCRIPTION, accountBalance, lastDayOf, monthOf, plannedItems, statement, type StatementEntry } from '@glife/domain/finance';
import { router } from 'expo-router';
import { Archive, ArrowLeftRight, Eye, EyeOff, Pencil, Scale, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useDetailBack, useDetailId } from '@/shared/navigation/Split';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, Card, Chip, ListGroup, OverflowMenu, Reveal, Screen, SearchField, Text, makeStyles, useToast, type OverflowMenuItem, type TextTone, Block, Columns, useFrame } from '@/shared/ui';

import { BalanceAdjustSheet } from '../components/BalanceAdjustSheet';
import { ACCOUNT_KIND_LABEL, ADJUSTMENT_ICON, TRANSFER_ICON, categoryHue, categoryIcon } from '../components/categories';
import { DeleteAccountSheet, usePlannedSheet, useTransactionSheet } from '../components/deleteSheets';
import { dm, todayIso, weekday } from '../components/format';
import { FinanceRow, HeroBalance, useCountedMoney, type RowTag, StatPair } from '../components/kit';
import { NewEntrySheet } from '../components/NewEntrySheet';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useOccurrences } from '../hooks/useFlows';
import { ChartSection } from '../components/charts/ChartBlocks';
import { LineChart } from '../components/charts/LineChart';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

type Filter = 'all' | 'expense' | 'income' | 'transfer';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Todas' },
  { value: 'expense', label: 'Gastos' },
  { value: 'income', label: 'Receitas' },
  { value: 'transfer', label: 'Transferências' },
];

const matches = (e: StatementEntry, f: Filter) =>
  f === 'all' ||
  (f === 'transfer' ? e.type === 'transfer' || !!e.invoiceCardId : e.type === f && !e.invoiceCardId);

export function StatementScreen() {
  const { money, signed, balance, toneOf } = useMoneyFormat();
  const { wide } = useFrame();
  const { hidden, toggle } = useMoneyVisibility();
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const end = lastDayOf(monthOf(today));
  const id = useDetailId();
  const back = useDetailBack('/financas/contas');
  const { data } = useFinance();
  const { archiveAccount } = useFinanceActions();
  const occurrences = useOccurrences(end);
  const account = data?.accounts.find((a) => a.id === id && a.kind !== 'credit_card') ?? null;
  const st = useMemo(() => (account && data ? statement(account, data, occurrences, today, end) : null), [account, data, occurrences, today, end]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [deleting, setDeleting] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const txSheet = useTransactionSheet();
  const plannedSheet = usePlannedSheet(today);
  const hero = useCountedMoney(st?.balance ?? 0, balance);

  if (!data) return <Screen>{null}</Screen>;
  if (!account || !st) {
    return (
      <Screen header={<BackHeader title="Conta" fallback="/financas" />}>
        <Text tone="tertiary">Conta não encontrada.</Text>
      </Screen>
    );
  }

  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const cards = new Map(data.accounts.map((a) => [a.id, a]));
  const adjustments = new Set(data.transactions.filter((tx) => tx.is_adjustment).map((tx) => tx.id));
  const invested = new Set((data.flows ?? []).map((f) => f.key));
  const query = q.trim().toLowerCase();
  const titleOf = (e: StatementEntry) =>
    e.invoiceCardId ? `Fatura ${cards.get(e.invoiceCardId)?.name ?? ''}` : e.description || categories.get(e.category_id ?? '')?.name || 'Lançamento';
  const days = st.days
    .map((d) => ({ ...d, entries: d.entries.filter((e) => matches(e, filter) && (!query || titleOf(e).toLowerCase().includes(query))) }))
    .filter((d) => d.entries.length > 0);

  // O mês em números e em linha (telas largas).
  const monthDays = st.days.filter((d) => d.date.slice(0, 7) === monthOf(today));
  const moves = monthDays.flatMap((d) => d.entries.filter((e) => !e.planned));
  const flow = { inflow: moves.reduce((n, e) => n + Math.max(0, e.amount), 0), outflow: moves.reduce((n, e) => n + Math.max(0, -e.amount), 0) };
  const line = [...monthDays].reverse().map((d) => ({ date: d.date, value: d.balance, future: d.date > today, today: d.date === today }));

  const archive = async () => {
    const pays = data.accounts.filter((c) => c.kind === 'credit_card' && !c.archived && c.payment_account_id === account.id);
    if (pays.length > 0) {
      toast({ message: `Esta conta paga a fatura de ${pays.map((c) => c.name).join(', ')}. Troque a conta pagadora antes.` });
      return;
    }
    try {
      const undo = await archiveAccount(account.id);
      toast({ message: 'Conta arquivada', icon: Archive, actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) });
      back();
    } catch (e) {
      console.warn('Falha ao arquivar a conta', e);
      toast({ message: 'Não foi possível arquivar a conta.' });
    }
  };
  const menu: OverflowMenuItem[] = [
    { label: 'Editar conta', icon: Pencil, onPress: () => router.push({ pathname: '/financas/nova-conta', params: { id: account.id } }) },
    { label: 'Ajustar saldo', icon: Scale, onPress: () => setAdjusting(true) },
    { label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggle },
    { label: 'Arquivar conta', icon: Archive, onPress: () => void archive(), separated: true },
    { label: 'Excluir conta', icon: Trash2, onPress: () => setDeleting(true), destructive: true },
  ];

  const open = (e: StatementEntry) => {
    if (e.invoiceCardId) return router.push({ pathname: '/financas/fatura/[id]', params: { id: e.invoiceCardId } });
    const flow = data.flows?.find((f) => f.key === e.key);
    if (flow?.asset_id) return router.push({ pathname: '/financas/investimento/[id]', params: { id: flow.asset_id, movementId: flow.key } });
    const row = data.transactions.find((tx) => tx.id === e.key);
    if (row) return txSheet.open(row);
    // Previsto calculado de uma regra (ainda sem linha gravada).
    const item = plannedItems([], occurrences).find((p) => p.key === e.key);
    if (item) plannedSheet.open(item);
  };
  const tagOf = (e: StatementEntry): RowTag | null =>
    e.late ? { label: 'Atrasado', tone: 'warning' } : e.today && e.planned ? { label: 'Hoje', tone: 'tonal' } : e.planned ? { label: 'Previsto', tone: 'neutral' } : null;
  const metaOf = (e: StatementEntry) =>
    e.invoiceCardId
      ? 'Pagamento da fatura'
      : invested.has(e.key)
        ? 'Investimento'
        : adjustments.has(e.key)
          ? ADJUSTMENT_DESCRIPTION
          : e.type === 'transfer'
            ? 'Transferência'
            : `${categories.get(e.category_id ?? '')?.name ?? 'Sem categoria'}${e.recurring ? ' · recorrente' : ''}`;

  return (
    <Screen
      header={<BackHeader title={account.name} subtitle={ACCOUNT_KIND_LABEL[account.kind]} fallback="/financas" right={<OverflowMenu label={`Mais opções de ${account.name}`} items={menu} />} />}
    >
      <MoneyFade>
        <Reveal>
{wide && line.length > 1 ? (
<Columns variant="equal" hug side={<ChartSection title="Saldo no mês"><LineChart points={line} accessibilityLabel={`Saldo de ${account.name} no mês`} resetKey={account.id} /></ChartSection>}>
          <View style={s.top}>
            <HeroBalance label="Saldo hoje" value={hero} caption={`Projetado em ${dm(end)} · ${balance(st.projected)}`} />
            {wide && (
              <StatPair
                items={[
                  { label: 'Entrou no mês', dot: 'positive', value: money(flow.inflow), valueTone: toneOf('success', 'primary') },
                  { label: 'Saiu no mês', dot: 'neutral', value: money(flow.outflow) },
                ]}
              />
            )}
            <View style={s.actions}>
              <View style={s.flex}>
                <Button label="Transferir" icon={ArrowLeftRight} variant={wide ? 'neutral' : 'secondary'} size="compact" fullWidth onPress={() => setTransferring(true)} />
              </View>
              <View style={s.flex}>
                <Button label="Ajustar saldo" icon={Scale} variant={wide ? 'neutral' : 'secondary'} size="compact" fullWidth onPress={() => setAdjusting(true)} />
              </View>
            </View>
          </View>
</Columns>
) : (
          <View style={s.top}>
            <HeroBalance label="Saldo hoje" value={hero} caption={`Projetado em ${dm(end)} · ${balance(st.projected)}`} />
            {wide && (
              <StatPair
                items={[
                  { label: 'Entrou no mês', dot: 'positive', value: money(flow.inflow), valueTone: toneOf('success', 'primary') },
                  { label: 'Saiu no mês', dot: 'neutral', value: money(flow.outflow) },
                ]}
              />
            )}
            <View style={s.actions}>
              <View style={s.flex}>
                <Button label="Transferir" icon={ArrowLeftRight} variant={wide ? 'neutral' : 'secondary'} size="compact" fullWidth onPress={() => setTransferring(true)} />
              </View>
              <View style={s.flex}>
                <Button label="Ajustar saldo" icon={Scale} variant={wide ? 'neutral' : 'secondary'} size="compact" fullWidth onPress={() => setAdjusting(true)} />
              </View>
            </View>
          </View>)}

          <View style={s.filters}>
            <SearchField value={q} onChangeText={setQ} placeholder="Buscar no extrato" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chips}>
              {FILTERS.map((f) => (
                <Chip key={f.value} size="sm" label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
              ))}
            </ScrollView>
          </View>
          {days.length === 0 && (
            <Card>
              <Text tone="tertiary" style={s.center}>
                Nada encontrado.
              </Text>
            </Card>
          )}
          {days.map((d) => {
            const isToday = d.date === today;
            const future = d.date > today;
            const labelTone: TextTone = isToday ? 'tonal' : future ? 'tertiary' : 'primary';
            return (
              <Block key={d.date}>
                <View style={s.dayHead}>
                  <Text variant="caption" tone={labelTone} style={s.bold} numberOfLines={1}>
                    {`${isToday ? 'Hoje · ' : future ? 'Previsto · ' : ''}${weekday(d.date)}, ${dm(d.date)}`}
                  </Text>
                  <Text variant="micro" tone="tertiary" numeric>
                    {`${d.projected || isToday ? 'Previsto' : 'Saldo'} ${balance(d.balance)}`}
                  </Text>
                </View>
                <ListGroup>
                  {d.entries.map((e) => {
                    const cat = categories.get(e.category_id ?? '');
                    const adjustment = adjustments.has(e.key);
                    const neutral = e.type === 'transfer' || adjustment || !!e.invoiceCardId || !cat;
                    return (
                      <FinanceRow
                        key={e.key}
                        icon={adjustment ? ADJUSTMENT_ICON : neutral ? TRANSFER_ICON : categoryIcon(cat?.icon)}
                        hue={neutral ? undefined : categoryHue(cat?.color)}
                        title={titleOf(e)}
                        tag={tagOf(e)}
                        meta={metaOf(e)}
                        value={signed(e.amount)}
                        valueTone={e.planned ? 'planned' : e.amount > 0 && e.type !== 'transfer' ? toneOf('positive', 'default') : 'default'}
                        onPress={() => open(e)}
                      />
                    );
                  })}
                </ListGroup>
              </Block>
            );
          })}
        </Reveal>
      </MoneyFade>
      {txSheet.element}
      {plannedSheet.element}
      <NewEntrySheet visible={transferring} onClose={() => setTransferring(false)} today={today} preset={{ type: 'transfer', accountId: account.id }} />
      <BalanceAdjustSheet
        account={adjusting ? account : null}
        currentCents={accountBalance(account, data.transactions, data.flows)}
        onClose={() => setAdjusting(false)}
        onAdjusted={() => setAdjusting(false)}
      />
      <DeleteAccountSheet account={account} open={deleting} onClose={() => setDeleting(false)} />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { gap: t.space[4] },
  actions: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
  filters: { gap: t.space[3] },
  chipScroll: { flexGrow: 0, marginHorizontal: -t.layout.gutter },
  chips: { gap: t.space[2], paddingHorizontal: t.layout.gutter, paddingVertical: t.space[0.5] },
  center: { textAlign: 'center' },
  dayHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], paddingHorizontal: t.space[1] },
  bold: { fontFamily: t.type.pillLabel.font, flexShrink: 1 },
}));
