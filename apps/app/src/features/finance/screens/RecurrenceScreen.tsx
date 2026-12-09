// Recorrência (protótipo v2, `is.recorrencia`): valor, descrição, categoria, conta, frequência, intervalo e fim de uma
// regra, as próximas ocorrências e "Salvar alterações" com "Aplicar a partir de quando?". Mudança vale daqui em
// diante: meses passados e ocorrências confirmadas não mudam. Menu: pular a próxima, encerrar e excluir.
import {
  addDays,
  addMonths,
  lastDayOf,
  monthOf,
  nextOccurrenceOf,
  plannedItems,
  upcomingDates,
  type Frequency,
  type IsoDate,
  type Recurrence,
} from '@glife/domain/finance';
import { useLocalSearchParams } from 'expo-router';
import { CalendarClock, CalendarDays, RotateCcw, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import {
  BackHeader,
  Button,
  Card,
  Chip,
  Dialog,
  EmptyState,
  Input,
  ListGroup,
  ModuleIcon,
  OverflowMenu,
  Reveal,
  Screen,
  SectionHeader,
  SegmentedControl,
  Text,
  makeStyles,
  useToast,
  type OverflowMenuItem,
} from '@/shared/ui';

import { TRANSFER_ICON, accountIcon, categoryHue, categoryIcon } from '../components/categories';
import { failureReason } from '../components/errors';
import { dm, dmy, todayIso, weekday } from '../components/format';
import { FinanceRow } from '../components/kit';
import { ChoiceSheet } from '../components/sheets';
import { DateRow, MoneyField, Stepper } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useOccurrences } from '../hooks/useFlows';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { endAfterCount, frequencyText } from '../view/planning';

type Apply = 'this' | 'next';
type End = 'after' | 'now';
type Ends = 'never' | 'date' | 'count';
const UNIT: Record<Frequency, string> = { weekly: 'semanas', monthly: 'meses', yearly: 'anos' };
const EVERY_ONE: Record<Frequency, string> = { weekly: 'Toda semana', monthly: 'Todo mês', yearly: 'Todo ano' };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function RecurrenceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data } = useFinance();
  const rule = data?.rules.find((r) => r.id === id && r.deleted_at === null) ?? null;
  if (!data) return <Screen>{null}</Screen>;
  if (!rule) {
    return (
      <Screen header={<BackHeader title="Recorrência" fallback="/financas/recorrentes" />}>
        <EmptyState title="Não encontrada" message="Esta recorrência não existe mais." mood="pensando" />
      </Screen>
    );
  }
  return <RuleEditor key={rule.id} rule={rule} />;
}

function RuleEditor({ rule }: { rule: Recurrence }) {
  const { money, signed, toneOf } = useMoneyFormat();
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const { data } = useFinance();
  const { changeRule, endRule, removeRule, settle } = useFinanceActions();
  const occurrences = useOccurrences(addDays(today, 800));

  const [cents, setCents] = useState<number | null>(rule.amount_cents);
  const [desc, setDesc] = useState(rule.description);
  const [catId, setCatId] = useState<string | null>(rule.category_id);
  const [accountId, setAccountId] = useState(rule.account_id);
  const [freq, setFreq] = useState<Frequency>(rule.frequency);
  const [every, setEvery] = useState(rule.interval_count);
  const [ends, setEnds] = useState<Ends>(rule.end_date ? 'date' : 'never');
  const [endDate, setEndDate] = useState<IsoDate>(rule.end_date ?? `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);
  const [times, setTimes] = useState(12);
  const [sheet, setSheet] = useState<'apply' | 'end' | 'delete' | null>(null);
  const [apply, setApply] = useState<Apply>('this');
  const [end, setEnd] = useState<End>('after');
  const [busy, setBusy] = useState(false);

  const monthStart = `${monthOf(today)}-01`;
  const nextMonthStart = `${addMonths(monthOf(today), 1)}-01`;
  const thisDate = upcomingDates(rule, monthStart, 1)[0] ?? null;
  const nextDate = upcomingDates(rule, nextMonthStart, 1)[0] ?? null;
  const anchor = thisDate ?? rule.start_date;
  const shape = { frequency: freq, interval_count: every, start_date: anchor };
  const finalDate = ends === 'date' ? endDate : ends === 'count' ? endAfterCount(shape, monthStart, times) : null;
  const preview = upcomingDates({ ...shape, end_date: finalDate }, monthStart, 4);

  const accounts = (data?.accounts ?? []).filter(
    (a) => a.deleted_at === null && !a.is_reserve && (!a.archived || a.id === rule.account_id) && (rule.type === 'expense' || a.kind !== 'credit_card'),
  );
  const cats = (data?.categories ?? []).filter((c) => c.kind === rule.type && (!c.archived || c.id === rule.category_id));
  const account = data?.accounts.find((a) => a.id === accountId);
  const category = data?.categories.find((c) => c.id === catId);
  const title = desc.trim() || category?.name || 'Recorrência';
  const value = cents ?? 0;
  const sign = rule.type === 'income' ? 1 : -1;
  const transfer = rule.type === 'transfer';
  const next = nextOccurrenceOf(rule, occurrences, today, account?.kind === 'credit_card');
  const thisMonthName = thisDate ? dm(thisDate).slice(3) : '';

  const changes = {
    amount_cents: value,
    description: desc.trim(),
    category_id: transfer ? null : catId,
    account_id: accountId,
    frequency: freq,
    interval_count: every,
    end_date: finalDate,
  };
  const applyFrom = (apply === 'this' ? thisDate : nextDate) ?? nextDate ?? thisDate ?? today;
  const applyOptions = [
    ...(thisDate ? [{ value: 'this' as const, title: 'Deste mês em diante', sub: `Vale já a partir de ${dmy(thisDate)}, inclusive o previsto que ainda espera confirmação` }] : []),
    ...(nextDate ? [{ value: 'next' as const, title: 'A partir do próximo mês', sub: thisDate ? `O de ${thisMonthName} continua como estava` : `A partir de ${dmy(nextDate)}` }] : []),
  ];

  const endAfter = lastDayOf(monthOf(today));
  const endNow = thisDate ? addDays(thisDate, -1) : null;
  const canEndNow = endNow !== null && endNow >= rule.start_date;
  const endOptions = [
    { value: 'after' as const, title: 'Depois deste mês', sub: thisDate ? `Última ocorrência em ${dmy(thisDate)}` : `Termina em ${dmy(endAfter)}` },
    ...(canEndNow ? [{ value: 'now' as const, title: 'Já neste mês', sub: 'Este mês não acontece' }] : []),
  ];

  const run = async (work: () => Promise<void>, ok: string, fail: string) => {
    setBusy(true);
    try {
      await work();
      setSheet(null);
      toast({ message: ok });
      goBackOr('/financas/recorrentes');
    } catch (e) {
      console.warn(fail, e);
      toast({ message: `${fail}: ${failureReason(e)}` });
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (!value) return toast({ message: 'Informe o valor' });
    if (ends === 'date' && endDate < anchor) return toast({ message: 'O fim precisa ser depois da próxima ocorrência' });
    void run(() => changeRule(rule, applyFrom, changes), `${title} atualizado a partir de ${dm(applyFrom)}`, 'Não foi possível salvar a recorrência');
  };

  const skipNext = async () => {
    const item = plannedItems(data?.transactions ?? [], occurrences)
      .filter((p) => p.recurrenceId === rule.id)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];
    if (!item) return toast({ message: 'Não há próxima ocorrência para pular' });
    try {
      const undo = await settle(item, 'skipped');
      toast({ message: `Pulada a de ${dm(item.date)}`, actionLabel: 'Desfazer', onAction: () => void undo().catch((e) => console.warn('Falha ao desfazer', e)) });
    } catch (e) {
      console.warn('Falha ao pular a ocorrência', e);
      toast({ message: `Não foi possível pular: ${failureReason(e)}` });
    }
  };

  const menu: OverflowMenuItem[] = [
    { label: 'Pular a próxima', icon: RotateCcw, onPress: () => void skipNext() },
    { label: 'Encerrar recorrência', icon: CalendarClock, onPress: () => setSheet('end'), separated: true },
    { label: 'Excluir recorrência', icon: Trash2, onPress: () => setSheet('delete'), destructive: true },
  ];

  return (
    <Screen
      header={<BackHeader title={title} subtitle="Recorrência" fallback="/financas/recorrentes" right={<OverflowMenu label={`Mais opções de ${title}`} items={menu} />} />}
      footer={<Button label="Salvar alterações" haptic fullWidth disabled={busy || applyOptions.length === 0} onPress={() => (value ? setSheet('apply') : save())} />}
    >
      <Reveal>
        <View style={s.head}>
          <ModuleIcon icon={transfer ? TRANSFER_ICON : categoryIcon(category?.icon)} hue={transfer ? undefined : categoryHue(category?.color)} tone={transfer ? 'neutral' : 'module'} />
          <View style={s.flex}>
            <Text variant="cardValue" numeric tone={rule.type === 'income' ? toneOf('success', 'primary') : 'primary'} numberOfLines={1} adjustsFontSizeToFit>
              {signed(sign * value)}
            </Text>
            <Text variant="small" tone="tertiary" numberOfLines={2}>
              {`${frequencyText(freq, every, { day: Number(anchor.slice(8, 10)), next: anchor })} · desde ${dmy(rule.start_date)}`}
            </Text>
          </View>
        </View>

        <Card>
          <View style={s.form}>
            <MoneyField label="Valor" cents={cents} onChange={setCents} hint={value !== rule.amount_cents ? `Antes: ${money(rule.amount_cents)}. Vale só daqui em diante.` : undefined} />
            <Input label="Descrição" value={desc} onChangeText={setDesc} maxLength={200} />
            {!transfer && cats.length > 0 && (
              <View style={s.field}>
                <Text variant="label" tone="secondary">
                  Categoria
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chips}>
                  {cats.map((c) => (
                    <Chip key={c.id} size="sm" icon={categoryIcon(c.icon)} label={c.name} selected={catId === c.id} onPress={() => setCatId(c.id)} />
                  ))}
                </ScrollView>
              </View>
            )}
            <View style={s.field}>
              <Text variant="label" tone="secondary">
                {transfer ? 'Sai de' : 'Conta ou cartão'}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chips}>
                {accounts
                  .filter((a) => !transfer || a.id !== rule.to_account_id)
                  .map((a) => (
                    <Chip key={a.id} size="sm" icon={accountIcon(a.kind)} label={a.name} selected={accountId === a.id} onPress={() => setAccountId(a.id)} />
                  ))}
              </ScrollView>
            </View>
          </View>
        </Card>

        <Card>
          <View style={s.form}>
            <View style={s.field}>
              <Text variant="label" tone="secondary">
                Frequência
              </Text>
              <SegmentedControl
                label="Frequência"
                options={[
                  { value: 'weekly', label: 'Semanal' },
                  { value: 'monthly', label: 'Mensal' },
                  { value: 'yearly', label: 'Anual' },
                ]}
                value={freq}
                onChange={setFreq}
              />
            </View>
            <View style={s.stepRow}>
              <View style={s.flex}>
                <Text variant="item">Intervalo</Text>
                <Text variant="caption" tone="tertiary">
                  {every > 1 ? `A cada ${every} ${UNIT[freq]}` : EVERY_ONE[freq]}
                </Text>
              </View>
              <Stepper label="Intervalo" value={every} onChange={setEvery} />
            </View>
            <View style={s.field}>
              <Text variant="label" tone="secondary">
                Quando termina
              </Text>
              <SegmentedControl
                label="Quando termina"
                options={[
                  { value: 'never', label: 'Nunca' },
                  { value: 'date', label: 'Em data' },
                  { value: 'count', label: 'Após N vezes' },
                ]}
                value={ends}
                onChange={setEnds}
              />
            </View>
            {ends === 'date' && <DateRow label="Última" date={endDate} onChange={setEndDate} />}
            {ends === 'count' && (
              <View style={s.stepRow}>
                <View style={s.flex}>
                  <Text variant="item">{`Mais ${times} ${times === 1 ? 'vez' : 'vezes'}`}</Text>
                  <Text variant="caption" tone="tertiary">
                    {finalDate ? `Última em ${dmy(finalDate)}` : ''}
                  </Text>
                </View>
                <Stepper label="Quantas vezes" value={times} onChange={setTimes} max={240} />
              </View>
            )}
          </View>
        </Card>

        <View style={s.block}>
          <SectionHeader title="Próximas ocorrências" />
          {preview.length === 0 ? (
            <Card>
              <Text tone="tertiary" style={s.center}>
                Nenhuma ocorrência futura.
              </Text>
            </Card>
          ) : (
            <ListGroup>
              {preview.map((d, i) => {
                const first = i === 0 && next !== null && next.date === d;
                const late = first && next.late;
                const isToday = first && d === today;
                return (
                  <FinanceRow
                    key={d}
                    icon={CalendarDays}
                    title={`${cap(weekday(d))}, ${d.slice(0, 4) === today.slice(0, 4) ? dm(d) : dmy(d)}`}
                    tag={late ? { label: 'Atrasado', tone: 'warning' } : isToday ? { label: 'Hoje', tone: 'tonal' } : null}
                    meta={late || isToday ? 'Espera confirmação' : `Prevista · ${account?.name ?? ''}`}
                    value={signed(sign * value)}
                    valueTone="muted"
                  />
                );
              })}
            </ListGroup>
          )}
        </View>
      </Reveal>

      <ChoiceSheet
        open={sheet === 'apply'}
        title="Aplicar a partir de quando?"
        subtitle="Os meses passados não mudam"
        options={applyOptions}
        value={applyOptions.some((o) => o.value === apply) ? apply : (applyOptions[0]?.value ?? 'next')}
        onChange={setApply}
        cta={busy ? 'Aplicando…' : 'Aplicar'}
        onGo={save}
        onClose={() => setSheet(null)}
      />
      <ChoiceSheet
        open={sheet === 'end'}
        title="Encerrar recorrência"
        subtitle={`${title} · ${money(rule.amount_cents)}`}
        options={endOptions}
        value={end}
        onChange={setEnd}
        note="Lançamentos já confirmados continuam no extrato."
        cta="Encerrar"
        danger
        onGo={() => void run(() => endRule(rule, end === 'now' && canEndNow ? endNow! : endAfter), 'Recorrência encerrada · os previstos futuros saíram', 'Não foi possível encerrar')}
        onClose={() => setSheet(null)}
      />
      <Dialog
        visible={sheet === 'delete'}
        onClose={() => {
          if (!busy) setSheet(null);
        }}
        title={`Excluir ${title}?`}
        message="A recorrência e os previstos dela vão para a lixeira. Os lançamentos já confirmados ficam no extrato."
        actions={
          <View style={s.row}>
            <View style={s.flex}>
              <Button label="Cancelar" variant="neutral" fullWidth disabled={busy} onPress={() => setSheet(null)} />
            </View>
            <View style={s.flex}>
              <Button
                label="Excluir"
                variant="danger"
                fullWidth
                loading={busy}
                onPress={() => void run(() => removeRule(rule), 'Recorrência excluída', 'Não foi possível excluir')}
              />
            </View>
          </View>
        }
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[3.5] },
  flex: { flex: 1, minWidth: 0, gap: t.space[0.5] },
  form: { gap: t.space[4] },
  field: { gap: t.space[2] },
  chipScroll: { marginHorizontal: -t.space[4] },
  chips: { gap: t.space[2], paddingHorizontal: t.space[4], paddingVertical: t.space[0.5] },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size.button },
  block: { gap: t.space[3] },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: t.space[2] },
}));
