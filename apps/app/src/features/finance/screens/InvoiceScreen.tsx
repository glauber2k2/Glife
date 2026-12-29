// Fatura de um cartão (protótipo v2, `is.fatura`): fatura por mês, total e situação, grade Fechamento · Vencimento ·
// Pago · Restante/Previstos, limite do cartão, compras e estornos, previstos, pagamentos e a regra de fechamento.
import { accountBalance, addDays, addMonths, invoiceDetail, lastDayOf, monthOf, type Month } from '@glife/domain/finance';
import { router, useLocalSearchParams } from 'expo-router';
import { Archive, CalendarCheck, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useDetailBack, useDetailId } from '@/shared/navigation/Split';

import { MoneyFade, useMoneyVisibility } from '@/shared/lib/MoneyVisibility';
import { BackHeader, Button, Card, ListGroup, OverflowMenu, ProgressBar, Reveal, Screen, SectionHeader, Tag, Text, makeStyles, useToast, type OverflowMenuItem, type TextTone, Block, Columns } from '@/shared/ui';

import { TRANSFER_ICON, categoryHue, categoryIcon } from '../components/categories';
import { DeleteAccountSheet, usePlannedSheet, useTransactionSheet } from '../components/deleteSheets';
import { MONTH_NAMES, dm, todayIso } from '../components/format';
import { FinanceRow, INVOICE_TAG_TONE, InfoNote, MonthPill } from '../components/kit';
import { INVOICE_STATUS } from '../components/status';
import { MonthSlide } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { invoiceTitle, useOccurrences, usePayInvoice } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const monthOk = (m: unknown): m is Month => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
const MAX_RANGE = 24;
const monthIndex = (m: Month) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));

export function InvoiceScreen() {
  const { money, signed, toneOf } = useMoneyFormat();
  const { hidden, toggle } = useMoneyVisibility();
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const params = useLocalSearchParams<{ mes?: string }>();
  const id = useDetailId();
  const back = useDetailBack('/financas/contas');
  const { data } = useFinance();
  const { archiveAccount } = useFinanceActions();
  const card = data?.accounts.find((a) => a.id === id && a.kind === 'credit_card') ?? null;
  const [month, setMonth] = useState<Month>(monthOk(params.mes) ? params.mes : monthOf(today));
  const [dir, setDir] = useState(1);
  const occurrences = useOccurrences(lastDayOf(addMonths(month, 1)));
  const detail = useMemo(() => (card && data ? invoiceDetail(card, month, data, occurrences, today) : null), [card, data, month, occurrences, today]);
  const pay = usePayInvoice(today);
  const txSheet = useTransactionSheet();
  const plannedSheet = usePlannedSheet(today);
  const [deleting, setDeleting] = useState(false);

  if (!data) return <Screen>{null}</Screen>;
  if (!card || !detail) {
    return (
      <Screen header={<BackHeader title="Cartão" fallback="/financas" />}>
        <Text tone="tertiary">Cartão não encontrado.</Text>
      </Screen>
    );
  }

  const payer = data.accounts.find((a) => a.id === card.payment_account_id);
  const categories = new Map(data.categories.map((c) => [c.id, c]));
  const { summary } = detail;
  const { status } = summary;
  const nextName = MONTH_NAMES[Number(addMonths(month, 1).slice(5, 7)) - 1];
  const thisName = MONTH_NAMES[Number(month.slice(5, 7)) - 1];
  const lastPayment = detail.payments.at(-1);
  const note = {
    open: `Compras até ${dm(addDays(summary.closingDate, -1))} entram nesta fatura; a partir de ${dm(summary.closingDate)}, na de ${nextName}.`,
    closed: `Fechou em ${dm(summary.closingDate)}. Compras desde então vão para a fatura de ${nextName}.`,
    partial: `${money(summary.paid)} pagos${lastPayment ? ` em ${dm(lastPayment.date)}` : ''}. Faltam ${money(summary.remaining)} até ${dm(summary.dueDate)}.`,
    paid: `Paga${lastPayment ? ` em ${dm(lastPayment.date)}` : ''}${payer ? ` com ${payer.name}` : ''}. As compras contam no orçamento de ${thisName}; o pagamento, não.`,
    overdue: `Venceu em ${dm(summary.dueDate)} sem pagamento completo. Faltam ${money(summary.remaining)}.`,
  }[status];
  const statusMeta = {
    open: `fecha ${dm(summary.closingDate)} · vence ${dm(summary.dueDate)}`,
    closed: `fechou ${dm(summary.closingDate)} · vence ${dm(summary.dueDate)}`,
    partial: `vence ${dm(summary.dueDate)} · falta ${money(summary.remaining)}`,
    paid: `venceu ${dm(summary.dueDate)}`,
    overdue: `venceu ${dm(summary.dueDate)} · falta ${money(summary.remaining)}`,
  }[status];
  const plannedSum = detail.planned.reduce((acc, p) => acc + (p.type === 'expense' ? p.amount_cents : -p.amount_cents), 0);
  const base = monthIndex(monthOf(today));
  const canGo = (delta: number) => Math.abs(monthIndex(addMonths(month, delta)) - base) <= MAX_RANGE;
  const go = (delta: number) => {
    if (!canGo(delta)) return;
    setDir(delta);
    setMonth(addMonths(month, delta));
  };
  const limit = card.credit_limit_cents;
  const used = Math.max(0, accountBalance(card, data.transactions, data.flows));
  const openPay = () => pay.open(card.id, month);

  const archive = async () => {
    try {
      const undo = await archiveAccount(card.id);
      toast({ message: 'Cartão arquivado · faturas guardadas', icon: Archive, actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) });
      back();
    } catch (e) {
      console.warn('Falha ao arquivar o cartão', e);
      toast({ message: 'Não foi possível arquivar o cartão.' });
    }
  };
  const menu: OverflowMenuItem[] = [
    { label: 'Editar cartão', icon: Pencil, onPress: () => router.push({ pathname: '/financas/nova-conta', params: { id: card.id } }) },
    ...(summary.remaining > 0 && status === 'open' ? [{ label: 'Pagar antes do fechamento', icon: CalendarCheck, onPress: openPay }] : []),
    { label: hidden ? 'Mostrar valores' : 'Ocultar valores', icon: hidden ? Eye : EyeOff, onPress: toggle },
    { label: 'Arquivar cartão', icon: Archive, onPress: () => void archive(), separated: true },
    { label: 'Excluir cartão', icon: Trash2, onPress: () => setDeleting(true), destructive: true },
  ];
  const grid: { label: string; value: string; tone: TextTone }[] = [
    { label: 'Fechamento', value: dm(summary.closingDate), tone: 'primary' },
    { label: 'Vencimento', value: dm(summary.dueDate), tone: status === 'overdue' ? 'danger' : 'primary' },
    { label: 'Pago', value: money(summary.paid), tone: summary.paid > 0 ? toneOf<TextTone>('success', 'primary') : 'primary' },
    status === 'open'
      ? { label: 'Previstos', value: money(plannedSum), tone: 'tertiary' }
      : { label: 'Restante', value: money(summary.remaining), tone: summary.remaining > 0 ? (status === 'overdue' ? 'danger' : 'primary') : 'tertiary' },
  ];

  return (
    <Screen
      header={<BackHeader title={card.name} subtitle="Cartão de crédito" fallback="/financas" right={<OverflowMenu label={`Mais opções de ${card.name}`} items={menu} />} />}
      toolbar={<MonthPill label={invoiceTitle(month)} onPrev={canGo(-1) ? () => go(-1) : undefined} onNext={canGo(1) ? () => go(1) : undefined} />}
      footer={
        summary.remaining > 0 ? (
          <Button
            label={status === 'open' ? 'Pagar antes do fechamento' : `Pagar fatura · ${money(summary.remaining)}`}
            variant={status === 'open' ? 'secondary' : 'primary'}
            haptic
            fullWidth
            onPress={openPay}
          />
        ) : undefined
      }
    >
      <MoneyFade>
        <MonthSlide id={month} direction={dir}>
          <Columns
 side={<Reveal>
<Block>
              <SectionHeader title="Compras e estornos" meta={`${detail.items.length} ${detail.items.length === 1 ? 'item' : 'itens'}`} />
              {detail.items.length === 0 ? (
                <Card>
                  <Text tone="tertiary" style={s.center}>
                    Nenhuma compra nesta fatura.
                  </Text>
                </Card>
              ) : (
                <ListGroup>
                  {detail.items.map((x) => {
                    const cat = categories.get(x.category_id ?? '');
                    const refund = x.type !== 'expense';
                    return (
                      <FinanceRow
                        key={x.id}
                        icon={categoryIcon(cat?.icon)}
                        hue={categoryHue(cat?.color)}
                        title={x.description || cat?.name || 'Compra'}
                        tag={x.installment_index ? { label: `${x.installment_index}/${x.installment_count}`, tone: 'neutral' } : refund ? { label: 'Estorno', tone: 'success' } : null}
                        meta={x.installment_index ? `Parcela ${x.installment_index} · compra de ${dm(x.date)}` : `${dm(x.date)}${cat ? ` · ${cat.name}` : ''}`}
                        value={refund ? signed(x.amount_cents) : money(x.amount_cents)}
                        valueTone={refund ? toneOf('positive', 'default') : 'default'}
                        onPress={() => txSheet.open(x)}
                      />
                    );
                  })}
                </ListGroup>
              )}
            </Block>

            {detail.planned.length > 0 && (
              <Block>
                <SectionHeader title="Previstos nesta fatura" meta={money(plannedSum)} />
                <ListGroup>
                  {detail.planned.map((p) => {
                    const cat = categories.get(p.category_id ?? '');
                    return (
                      <FinanceRow
                        key={p.key}
                        icon={categoryIcon(cat?.icon)}
                        hue={categoryHue(cat?.color)}
                        title={p.description || cat?.name || 'Previsto'}
                        tag={{ label: 'Previsto', tone: 'neutral' }}
                        meta={`${dm(p.date)}${p.recurrenceId ? ' · recorrente' : cat ? ` · ${cat.name}` : ''}`}
                        value={money(p.amount_cents)}
                        valueTone="planned"
                        onPress={() => plannedSheet.open(p)}
                      />
                    );
                  })}
                </ListGroup>
              </Block>
            )}

            {detail.payments.length > 0 && (
              <Block>
                <SectionHeader title="Pagamentos" />
                <ListGroup>
                  {detail.payments.map((p) => (
                    <FinanceRow
                      key={p.id}
                      icon={TRANSFER_ICON}
                      title="Pagamento da fatura"
                      meta={`${dm(p.date)} · do ${data.accounts.find((a) => a.id === p.account_id)?.name ?? ''}`}
                      value={money(p.amount_cents)}
                      valueTone={toneOf('positive', 'default')}
                      onPress={() => txSheet.open(p)}
                    />
                  ))}
                </ListGroup>
              </Block>
            )}
            <InfoNote>{note}</InfoNote>
          </Reveal>}
>
<Reveal>

            <View style={s.hero}>
              <Text variant="small" tone="tertiary">
                {invoiceTitle(month)}
              </Text>
              <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit>
                {money(summary.total)}
              </Text>
              <View style={s.status}>
                <Tag label={INVOICE_STATUS[status].label} tone={INVOICE_TAG_TONE[status]} />
                <Text variant="caption" tone="tertiary" numeric style={s.flex} numberOfLines={1}>
                  {statusMeta}
                </Text>
              </View>
            </View>

            <Card>
              <View style={s.grid}>
                {grid.map((g) => (
                  <View key={g.label} style={s.cell}>
                    <Text variant="micro" tone="tertiary">
                      {g.label}
                    </Text>
                    <Text variant="item" numeric tone={g.tone} style={s.semibold}>
                      {g.value}
                    </Text>
                  </View>
                ))}
              </View>
            </Card>

            {limit !== null && limit > 0 && (
              <Card gap={s.limit.gap}>
                <View style={s.limitHead}>
                  <Text variant="item" style={s.semibold}>
                    Limite do cartão
                  </Text>
                  <Text variant="micro" tone="tertiary" numeric>
                    {`${money(used)} de ${money(limit)}`}
                  </Text>
                </View>
                <ProgressBar value={Math.min(1, used / limit)} tone="neutral" thickness="budget" label="Limite usado" />
                <Text variant="micro" tone="tertiary" numeric>
                  {`Disponível ${money(Math.max(0, limit - used))} · inclui as parcelas futuras`}
                </Text>
              </Card>
            )}

            </Reveal>
</Columns>
        </MonthSlide>
      </MoneyFade>
      {pay.element}
      {txSheet.element}
      {plannedSheet.element}
      <DeleteAccountSheet account={card} open={deleting} onClose={() => setDeleting(false)} />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { gap: t.space[1.5] },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[1] },
  flex: { flex: 1, minWidth: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[3.5] },
  cell: { width: '50%', gap: t.space[0.5], paddingRight: t.space[3] },
  semibold: { fontFamily: t.type.pillLabel.font },
  limit: { gap: t.space[2.5] },
  limitHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  center: { textAlign: 'center' },
}));
