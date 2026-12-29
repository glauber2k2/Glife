// Folha "Novo lançamento" (protótipo v2, `sh.is.novo`). Ordem: tipo, valor (teclado do aparelho), descrição, categoria
// (com a linha do orçamento), conta ou cartão, parcelas (cartão), origem e destino (transferência), data, "É previsto"
// e "Repetir". Da fila do banco, os valores chegam preenchidos com selos e há "Lembrar a categoria" e "Descartar".
import {
  addDays,
  addMonths,
  budgetFor,
  cycleOf,
  monthOf,
  monthSummary,
  invoiceDates,
  invoiceMonthFor,
  nextDayOfMonth,
  installmentAmount,
  type Account,
  type Frequency,
  type IsoDate,
  type TxType,
  type InstallmentAmountMode,
} from '@glife/domain/finance';
import { router } from 'expo-router';
import type { EntryPrefill } from '@glife/domain/openfinance';
import { Landmark, Pencil, Sparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';

import { LinkedNotesField, useLinkedNotes } from '@/features/links';
import { Button, Chip, Icon, Input, SegmentedControl, Sheet, Switch, Tag, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions, type CreatedEntry, type EntryForm as EntryFormValues } from '../hooks/useFinanceActions';
import { InstallmentAmountChoice } from './InstallmentAmountChoice';
import { accountIcon, categoryIcon } from './categories';
import { MONTH_NAMES, dm, dmy, relativeDay, tinyInstallmentsHint } from './format';
import { InfoNote } from './kit';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { DateRow, DayField, MoneyField, NoCategoriesNote, SwitchRow } from './ui';

type Rep = 'none' | Frequency;
type DateChoice = 'yesterday' | 'today' | 'tomorrow' | 'other';
const REPS: { value: Rep; label: string }[] = [
  { value: 'none', label: 'Não se repete' },
  { value: 'weekly', label: 'Semanal' },
  { value: 'monthly', label: 'Mensal' },
  { value: 'yearly', label: 'Anual' },
];
const PARCS = [1, 2, 3, 4, 5, 6, 10, 12] as const;
const TYPES = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Receita' },
  { value: 'transfer', label: 'Transferência' },
] as const;

export interface NewEntryPreset {
  repeat?: boolean;
  planned?: boolean;
  /** abre já num tipo (ex.: "Transferir" do extrato) */
  type?: TxType;
  /** conta de origem já escolhida */
  accountId?: string;
  /** Veio da fila do banco: valores iniciais, selos "do banco"/"Editado", "Lembrar a categoria" e "Descartar". */
  bank?: BankPreset;
}

export interface BankPreset {
  prefill: EntryPrefill;
  bankName: string;
  /** Ex.: "Cartão Nubank · 27/11" */
  sourceLabel: string;
  /** Chamado depois de criar o lançamento; se lançar erro, o lançamento já foi desfeito por quem chamou. */
  onSaved: (created: CreatedEntry, form: EntryFormValues, remember: boolean) => Promise<void>;
  onDiscard: () => void;
  /** "Lembrar a categoria" começa ligado? (preferência do aparelho) */
  rememberDefault?: boolean;
}

const SOURCE_LABEL = { learned: 'Lembrado de compras anteriores', bank: 'Sugerida pelo banco' } as const;

function AutoBadge({ edited, label }: { edited: boolean; label: string }) {
  return <Tag label={edited ? 'Editado' : label} tone={edited ? 'neutral' : 'tonal'} icon={edited ? Pencil : Sparkles} />;
}

const monthLabel = (m: string) => MONTH_NAMES[Number(m.slice(5, 7)) - 1]!;
const monthYear = (m: string, today: IsoDate) =>
  m.slice(0, 4) === today.slice(0, 4) ? monthLabel(m) : `${monthLabel(m)} de ${m.slice(0, 4)}`;

type Props = {
  visible: boolean;
  onClose: () => void;
  today: IsoDate;
  preset?: NewEntryPreset;
};

/** Cada abertura começa do zero: o formulário remonta com uma chave nova. */
export function NewEntrySheet(props: Props) {
  const [session, setSession] = useState(0);
  const [wasVisible, setWasVisible] = useState(props.visible);
  if (props.visible !== wasVisible) {
    setWasVisible(props.visible);
    if (props.visible) setSession((n) => n + 1);
  }
  return (
    <Sheet visible={props.visible} onClose={props.onClose} title="Novo lançamento">
      <EntryForm key={session} {...props} />
    </Sheet>
  );
}

function EntryForm({ onClose, today, preset }: Props) {
  const { money } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { height } = useWindowDimensions();
  const { data } = useFinance();
  const { createEntry, discardEntry } = useFinanceActions();
  const linked = useLinkedNotes('tx', undefined);

  const accounts = useMemo(() => (data?.accounts ?? []).filter((a) => !a.archived), [data]);
  const banks = accounts.filter((a) => a.kind !== 'credit_card');
  const everyday = banks.filter((a) => !a.is_reserve);
  const cards = accounts.filter((a) => a.kind === 'credit_card');
  const categories = (data?.categories ?? []).filter((c) => !c.archived);

  const bank = preset?.bank;
  const pf = bank?.prefill;
  const yesterday = addDays(today, -1);
  const tomorrow = addDays(today, 1);
  const [type, setType] = useState<TxType>(pf?.type ?? preset?.type ?? 'expense');
  const [cents, setCents] = useState(pf?.cents ?? 0);
  const [desc, setDesc] = useState(pf?.description ?? '');
  const [catId, setCatId] = useState<string | null>(() =>
    pf ? pf.categoryId : preset?.type === 'transfer' ? null : (categories.find((c) => c.kind === (preset?.type === 'income' ? 'income' : 'expense'))?.id ?? null),
  );
  const [acctId, setAcctId] = useState<string | null>(() => pf?.accountId ?? preset?.accountId ?? everyday[0]?.id ?? banks[0]?.id ?? null);
  const [toId, setToId] = useState<string | null>(() =>
    preset?.type === 'transfer' ? (accounts.find((a) => a.id !== (preset.accountId ?? everyday[0]?.id))?.id ?? null) : null,
  );
  const [parc, setParc] = useState(pf?.installments ?? 1);
  // O banco informa o valor de cada parcela.
  const [amountMode, setAmountMode] = useState<InstallmentAmountMode>(pf && pf.installments > 1 ? 'installment' : 'total');
  const [edited, setEdited] = useState<ReadonlySet<string>>(() => new Set());
  const mark = (field: string) => {
    if (bank) setEdited((prev) => (prev.has(field) ? prev : new Set(prev).add(field)));
  };
  const [remember, setRemember] = useState(bank?.rememberDefault ?? true);
  const [planned, setPlanned] = useState(!!preset?.planned);
  const [rep, setRep] = useState<Rep>(preset?.repeat ? 'monthly' : 'none');
  const repeat = rep !== 'none';
  /** dia da cobrança nas repetições por mês; acompanha a data até ser editado; null = campo vazio */
  const [chargeDay, setChargeDay] = useState<number | null>(() => Number((pf?.date ?? today).slice(8, 10)));
  const [chargeEdited, setChargeEdited] = useState(false);
  const [ends, setEnds] = useState<'never' | 'date'>('never');
  const [endDate, setEndDate] = useState<IsoDate>(`${Number(today.slice(0, 4)) + 1}${today.slice(4)}`);
  const initialDate = pf?.date ?? today;
  const [choice, setChoice] = useState<DateChoice>(initialDate === today ? 'today' : initialDate === yesterday ? 'yesterday' : initialDate === tomorrow ? 'tomorrow' : 'other');
  const [otherDate, setOtherDate] = useState<IsoDate>(initialDate);
  const date: IsoDate = { yesterday, today, tomorrow, other: otherDate }[choice];
  const pickDate = (c: DateChoice, d: IsoDate) => {
    mark('date');
    setChoice(c);
    if (c === 'tomorrow') setPlanned(true);
    if (!chargeEdited) setChargeDay(Number(d.slice(8, 10)));
  };
  const [saving, setSaving] = useState(false);

  const account: Account | undefined = accounts.find((a) => a.id === acctId);
  const isCard = type === 'expense' && account?.kind === 'credit_card';
  const sources = type === 'expense' ? [...everyday, ...cards] : type === 'income' ? everyday : banks;
  const targets = accounts.filter((a) => a.id !== acctId);
  const target = accounts.find((a) => a.id === toId);
  const catsForType = categories.filter((c) => c.kind === (type === 'income' ? 'income' : 'expense'));
  const category = categories.find((c) => c.id === catId);

  const changeType = (next: TxType) => {
    setType(next);
    setParc(1);
    setCatId(categories.find((c) => c.kind === (next === 'income' ? 'income' : 'expense'))?.id ?? null);
    if (next !== 'expense' && account?.kind === 'credit_card') setAcctId(everyday[0]?.id ?? banks[0]?.id ?? null);
    if (next === 'transfer') setToId(accounts.find((a) => a.id !== (acctId ?? banks[0]?.id))?.id ?? null);
  };

  const monthly = rep === 'monthly';
  const day = chargeDay ?? Number(date.slice(8, 10));
  // Com dia da cobrança, a 1ª ocorrência é o próximo dia escolhido a partir da data; no futuro, fica prevista.
  const firstDate: IsoDate = monthly ? nextDayOfMonth(date, day) : date;
  const firstPlanned = planned || firstDate > today;

  const hasInstallments = isCard && parc > 1 && !repeat;
  let amount: ReturnType<typeof installmentAmount> | null = null;
  try {
    amount = installmentAmount(cents, hasInstallments ? parc : 1, hasInstallments ? amountMode : 'total');
  } catch { /* O formulário mantém o valor e impede salvar fora do limite. */ }
  // Cada parcela precisa de pelo menos 1 centavo: total menor que o número de parcelas não salva.
  const tiny = hasInstallments ? tinyInstallmentsHint(amount?.amounts, parc) : null;
  const amountHint = !amount ? 'O valor total excede o limite permitido.' : (tiny ?? undefined);

  let invoiceTxt = '';
  if (isCard && account) {
    const cycle = cycleOf(account);
    const first = invoiceMonthFor(firstDate, cycle);
    const each = hasInstallments && amount ? `${parc}× de ${money(amount.amounts[0] ?? 0)} · ` : '';
    invoiceTxt = `${each}1ª ${hasInstallments ? 'parcela' : 'cobrança'} na fatura de ${monthYear(first, today)} (vence ${dm(invoiceDates(first, cycle).dueDate)})${
      hasInstallments ? ` · última na de ${monthYear(addMonths(first, parc - 1), today)}` : ''
    }.`;
  }

  // Linha do orçamento da categoria escolhida, no mês da data do gasto.
  const budgetLine = (() => {
    if (type !== 'expense' || !category || !data) return null;
    const month = monthOf(firstDate);
    const limit = budgetFor(category.id, month, data.budgets);
    if (!limit) return `${category.name} não tem orçamento`;
    const spent = monthSummary(month, { transactions: data.transactions, occurrences: [], accounts: data.accounts, flows: data.flows }).byCategory.get(category.id)?.confirmed ?? 0;
    return `${category.name}: ${money(spent)} de ${money(limit)} em ${monthLabel(month)}`;
  })();

  const parcOptions = pf && !PARCS.includes(pf.installments as (typeof PARCS)[number]) ? [...PARCS, pf.installments].sort((a, b) => a - b) : PARCS;
  const transferNote =
    target?.kind === 'credit_card' ? 'Pagamento de fatura: é transferência, não é gasto.' : 'Transferência não conta no orçamento.';
  const canSave =
    cents > 0 && !!amount && !tiny && !!acctId && (type !== 'transfer' || !!toId) && (!monthly || chargeDay !== null) && (!bank || type === 'transfer' || !!catId) && !saving;
  const saveLabel =
    firstPlanned || repeat ? 'Agendar previsto' : type === 'expense' ? 'Salvar gasto' : type === 'income' ? 'Salvar receita' : 'Salvar transferência';

  const save = async () => {
    if (!canSave || !acctId || !amount) return;
    setSaving(true);
    try {
      const form: EntryFormValues = {
        type,
        cents: amount.totalCents,
        description: desc,
        categoryId: type === 'transfer' ? null : catId,
        accountId: acctId,
        toAccountId: type === 'transfer' ? toId : null,
        installments: isCard && !repeat ? parc : 1,
        date: firstDate,
        planned: firstPlanned,
        repeat: repeat ? { frequency: rep as Frequency, interval: 1, endDate: ends === 'date' ? endDate : null } : null,
      };
      const created = await createEntry(form);
      // Tudo ou nada: se as notas não se ligam, o lançamento recém-criado sai de novo.
      if (!repeat && linked.notes.length) {
        for (const id of created.txIds) {
          await linked.apply(id).catch(async (e: unknown) => {
            await discardEntry(created).catch(() => undefined);
            throw e;
          });
        }
      }
      // Da fila do banco: quem abriu marca a importação (e mostra o aviso com Desfazer).
      if (bank) {
        await bank.onSaved(created, form, remember);
        onClose();
        return;
      }
      onClose();
      toast({
        message:
          firstPlanned || repeat
            ? 'Previsto agendado'
            : type === 'expense'
              ? 'Gasto salvo'
              : type === 'income'
                ? 'Receita salva'
                : 'Transferência salva',
      });
    } catch (e) {
      console.warn('Falha ao salvar o lançamento', e);
      toast({ message: 'Não foi possível salvar. Confira os campos.' });
    } finally {
      setSaving(false);
    }
  };

  const chipRow = (children: React.ReactNode) => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.hScroll} contentContainerStyle={s.hRow} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );

  return (
    <View style={[s.root, { maxHeight: height - t.space[12] * 3 }]}>
      <ScrollView style={s.scroll} contentContainerStyle={s.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {bank && (
          <View style={s.source}>
            <Icon icon={Landmark} size={t.icon.small} color="textSecondary" />
            <View style={s.flex}>
              <Text variant="label">Veio do {bank.bankName}</Text>
              <Text variant="mono" tone="tertiary" numberOfLines={1}>
                {bank.prefill.raw}
              </Text>
              <Text variant="caption" tone="tertiary">
                {bank.sourceLabel}
              </Text>
            </View>
          </View>
        )}
        <SegmentedControl
          label="Tipo de lançamento"
          options={TYPES}
          value={type}
          onChange={(v) => {
            mark('type');
            changeType(v);
          }}
        />
        {hasInstallments && <InstallmentAmountChoice value={amountMode} onChange={setAmountMode} />}
        <MoneyField
          large
          autoFocus
          label={hasInstallments ? (amountMode === 'installment' ? 'Valor da parcela' : 'Valor total') : 'Valor'}
          cents={cents || null}
          onChange={(c) => {
            mark('cents');
            setCents(c ?? 0);
          }}
          hint={amountHint}
        />
        {bank && (
          <View style={s.badgeRow}>
            <AutoBadge edited={edited.has('cents')} label="Valor do banco" />
          </View>
        )}
        <Input
          label="Descrição"
          value={desc}
          onChangeText={(v) => {
            mark('desc');
            setDesc(v);
          }}
          placeholder="Ex.: Mercado"
          maxLength={200}
          hint={bank ? `No banco: ${bank.prefill.raw}` : undefined}
        />

        {type !== 'transfer' && (
          <View style={s.field}>
            <View style={s.labelRow}>
              <Text variant="label" tone="tertiary">
                Categoria
              </Text>
              {bank &&
                (pf?.categorySource && !edited.has('cat') ? (
                  <AutoBadge edited={false} label={SOURCE_LABEL[pf.categorySource]} />
                ) : !catId ? (
                  <Tag label="Escolha uma" tone="warning" />
                ) : edited.has('cat') ? (
                  <AutoBadge edited label="" />
                ) : null)}
            </View>
            {catsForType.length === 0 ? (
              <NoCategoriesNote
                kind={type === 'income' ? 'income' : 'expense'}
                onCreate={() => {
                  onClose();
                  router.push({ pathname: '/financas/categoria/[id]', params: { id: 'novo', tipo: type === 'income' ? 'income' : 'expense' } });
                }}
              />
            ) : (
              chipRow(
                catsForType.map((c) => (
                  <Chip
                    key={c.id}
                    size="sm"
                    label={c.name}
                    icon={categoryIcon(c.icon)}
                    selected={catId === c.id}
                    onPress={() => {
                      mark('cat');
                      setCatId(c.id);
                    }}
                  />
                )),
              )
            )}
            {budgetLine && (
              <Text variant="micro" tone="tertiary" numeric>
                {budgetLine}
              </Text>
            )}
          </View>
        )}

        <View style={s.field}>
          <View style={s.labelRow}>
            <Text variant="label" tone="tertiary">
              {type === 'transfer' ? 'Sai de' : type === 'income' ? 'Conta' : 'Conta ou cartão'}
            </Text>
            {bank && pf?.accountId && <AutoBadge edited={edited.has('acct')} label="Do banco" />}
          </View>
          {chipRow(
            sources.map((a) => (
              <Chip
                key={a.id}
                size="sm"
                label={a.name}
                icon={accountIcon(a.kind)}
                selected={acctId === a.id}
                onPress={() => {
                  mark('acct');
                  setAcctId(a.id);
                  if (a.kind !== 'credit_card') setParc(1);
                  if (toId === a.id) setToId(null);
                }}
              />
            )),
          )}
        </View>

        {isCard && !repeat && (
          <View style={s.field}>
            <Text variant="label" tone="tertiary">
              Parcelas
            </Text>
            {chipRow(parcOptions.map((n) => <Chip key={n} size="sm" numeric label={n === 1 ? 'à vista' : `${n}×`} selected={parc === n} onPress={() => setParc(n)} />))}
          </View>
        )}
        {isCard && <InfoNote>{invoiceTxt}</InfoNote>}

        {type === 'transfer' && (
          <>
            <View style={s.field}>
              <Text variant="label" tone="tertiary">
                Vai para
              </Text>
              {chipRow(targets.map((a) => <Chip key={a.id} size="sm" label={a.name} icon={accountIcon(a.kind)} selected={toId === a.id} onPress={() => setToId(a.id)} />))}
            </View>
            <InfoNote>{transferNote}</InfoNote>
          </>
        )}

        <View style={s.field}>
          <Text variant="label" tone="tertiary">
            {monthly ? 'A partir de' : 'Data'}
          </Text>
          <View style={s.wrap}>
            <Chip size="sm" label="Ontem" selected={choice === 'yesterday'} onPress={() => pickDate('yesterday', yesterday)} />
            <Chip size="sm" label="Hoje" selected={choice === 'today'} onPress={() => pickDate('today', today)} />
            <Chip size="sm" label="Amanhã" selected={choice === 'tomorrow'} onPress={() => pickDate('tomorrow', tomorrow)} />
            <Chip size="sm" label="Outra data" selected={choice === 'other'} onPress={() => pickDate('other', otherDate)} />
          </View>
          {choice === 'other' && (
            <DateRow
              date={otherDate}
              hint={bank && !edited.has('date') ? `Dia da compra · ${relativeDay(otherDate, today) ?? dm(otherDate)}` : relativeDay(otherDate, today)}
              onChange={(d) => {
                mark('date');
                setOtherDate(d);
                if (!chargeEdited) setChargeDay(Number(d.slice(8, 10)));
              }}
            />
          )}
        </View>

        {bank && type !== 'transfer' ? (
          <View style={s.switchBox}>
            <SwitchRow
              title="Lembrar a categoria"
              sub="As próximas deste lugar já vêm assim"
              control={<Switch label="Lembrar a categoria" value={remember} onChange={setRemember} />}
            />
          </View>
        ) : null}
        {!bank && (
          <View style={s.switchBox}>
            <SwitchRow
              title="É previsto"
              sub="Confirma no dia: o saldo só muda quando você confirmar"
              control={<Switch label="É previsto" value={planned} onChange={setPlanned} />}
            />
          </View>
        )}

        {!bank && (
          <View style={s.field}>
            <Text variant="label" tone="tertiary">
              Repetir
            </Text>
            {chipRow(REPS.map((r) => <Chip key={r.value} size="sm" label={r.label} selected={rep === r.value} onPress={() => setRep(r.value)} />))}
          </View>
        )}
        {repeat && (
          <View style={s.repeat}>
            {monthly && (
              <DayField
                label="Dia da cobrança"
                value={chargeDay}
                onChange={(v) => {
                  setChargeEdited(true);
                  setChargeDay(v);
                }}
                hint={`1ª cobrança em ${dmy(firstDate)}${day > 28 ? ' · em mês mais curto, cai no último dia' : ''}`}
              />
            )}
            <View style={s.inline}>
              <Text variant="chip" tone="secondary">
                Termina
              </Text>
              <SegmentedControl
                label="Quando termina"
                options={[
                  { value: 'never', label: 'Nunca' },
                  { value: 'date', label: 'Em data' },
                ]}
                value={ends}
                onChange={setEnds}
              />
            </View>
            {ends === 'date' && <DateRow label="Última" date={endDate} onChange={setEndDate} />}
          </View>
        )}
        {!repeat && <LinkedNotesField state={linked} />}
      </ScrollView>

      {bank ? (
        <View style={s.footer}>
          <View style={s.flex}>
            <Button label="Descartar" variant="neutral" fullWidth disabled={saving} onPress={bank.onDiscard} />
          </View>
          <View style={s.flex}>
            <Button label="Salvar lançamento" fullWidth haptic disabled={!canSave} loading={saving} onPress={save} />
          </View>
        </View>
      ) : (
        <Button label={saveLabel} fullWidth haptic disabled={!canSave} loading={saving} onPress={save} />
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { gap: t.space[3] },
  scroll: { flexGrow: 0, marginHorizontal: -t.space[5] },
  scrollContent: { gap: t.space[4.5], paddingHorizontal: t.space[5], paddingTop: t.space[1], paddingBottom: t.space[2] },
  field: { gap: t.space[2] },
  hScroll: { flexGrow: 0, marginHorizontal: -t.space[5] },
  hRow: { gap: t.space[2], paddingHorizontal: t.space[5], paddingVertical: t.space[0.5] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  flex: { flex: 1 },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    padding: t.space[3],
    borderRadius: t.radius.field,
    backgroundColor: t.colors.soft,
  },
  badgeRow: { flexDirection: 'row', justifyContent: 'center', marginTop: -t.space[2] },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2], flexWrap: 'wrap' },
  switchBox: { backgroundColor: t.colors.bg, borderRadius: t.radius.fieldLarge, paddingHorizontal: t.space[4], paddingVertical: t.space[1] },
  footer: { flexDirection: 'row', gap: t.space[2.5] },
  repeat: { gap: t.space[3] },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space[2.5], flexWrap: 'wrap' },
}));
