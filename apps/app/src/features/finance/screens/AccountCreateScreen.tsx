// Nova conta ou cartão (protótipo v2, `is.novaConta`): passo 1 escolhe o tipo e preenche nome e saldo (conta) ou
// nome, dias, limite e conta pagadora (cartão); o cartão tem o passo 2, "Este cartão já está em uso?", que traz a
// fatura em aberto e os parcelamentos. A gravação é tudo ou nada (`createCard`/`createAccount`).
import { INSTALLMENTS_MAX, TX_DESCRIPTION_MAX } from '@glife/domain/finance';
import { CalendarCheck, CreditCard, Landmark, PiggyBank, Plus, Receipt, Sparkles, Wallet, X, type LucideIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import { BackHeader, Button, Card, Chip, Icon, IconButton, Input, ListGroup, Reveal, Screen, SectionHeader, Sheet, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { bestDayText, newAccountProblem, openingInvoiceCents, parcelProblem, pendingInstallments, type AccountKind } from '../components/accountWizard';
import { failureReason as reasonOf } from '../components/errors';
import { FinanceRow, InfoNote } from '../components/kit';
import { DayField, MoneyField } from '../components/ui';
import { OptionCard, OptionTile } from '../components/wizard';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { todayIso } from '../components/format';

const HOME = '/financas/contas';
const PARCEL_DIGITS = String(INSTALLMENTS_MAX).length;
const TYPES: { kind: AccountKind; title: string; sub: string; icon: LucideIcon; placeholder: string }[] = [
  { kind: 'checking', title: 'Conta corrente', sub: 'Dia a dia', icon: Landmark, placeholder: 'Ex.: Nubank' },
  { kind: 'savings', title: 'Poupança', sub: 'Dinheiro guardado', icon: PiggyBank, placeholder: 'Ex.: Poupança Caixa' },
  { kind: 'cash', title: 'Carteira', sub: 'Dinheiro vivo', icon: Wallet, placeholder: 'Ex.: Carteira' },
  { kind: 'credit_card', title: 'Cartão de crédito', sub: 'Fatura e parcelas', icon: CreditCard, placeholder: 'Ex.: Nubank Ultravioleta' },
];
const BALANCE_QUICK = [
  { cents: 0, label: 'Começar com R$ 0' },
  { cents: 10000, label: 'R$ 100' },
  { cents: 50000, label: 'R$ 500' },
  { cents: 100000, label: 'R$ 1.000' },
] as const;

interface Parcel {
  /** só para a lista (chave estável); não vai para o banco */
  id: number;
  description: string;
  cents: number;
  index: number;
  count: number;
}
let parcelSeq = 0;

export function AccountCreateScreen() {
  const s = useStyles();
  const toast = useToast();
  const today = todayIso();
  const { money } = useMoneyFormat();
  const { data, refresh } = useFinance();
  const { createAccount, createCard } = useFinanceActions();
  const [step, setStep] = useState<1 | 2>(1);
  const [kind, setKind] = useState<AccountKind>('checking');
  const [name, setName] = useState('');
  const [balance, setBalance] = useState<number | null>(null);
  const [negative, setNegative] = useState(false);
  const [closing, setClosing] = useState<number | null>(null);
  const [due, setDue] = useState<number | null>(null);
  const [limit, setLimit] = useState<number | null>(null);
  const [payerPick, setPayerPick] = useState<string | null>(null);
  const [inUse, setInUse] = useState<'bring' | 'zero'>('bring');
  const [openCents, setOpenCents] = useState<number | null>(null);
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const banks = (data?.accounts ?? []).filter((a) => a.kind !== 'credit_card' && a.deleted_at === null && !a.archived && !a.is_reserve);
  // Pagadora escolhida que sumiu (arquivada/apagada) cai na primeira que pode pagar.
  const payerId = payerPick !== null && banks.some((b) => b.id === payerPick) ? payerPick : (banks[0]?.id ?? null);
  const isCard = kind === 'credit_card';
  const type = TYPES.find((x) => x.kind === kind)!;
  const leave = () => goBackOr(HOME);
  const back = () => {
    if (busy.current) return;
    if (step === 2) setStep(1);
    else leave();
  };

  const save = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      const result = isCard
        ? await createCard(
            {
              name: name.trim(),
              closingDay: closing!,
              dueDay: due!,
              limitCents: limit,
              payerId: payerId!,
              existing:
                inUse === 'bring'
                  ? { openCents: openCents ?? 0, parcels: parcels.map(({ description, cents, index, count }) => ({ description, cents, index, count })) }
                  : null,
            },
            today,
          )
        : await createAccount({ kind: kind as Exclude<AccountKind, 'credit_card'>, name: name.trim(), initialCents: (kind === 'checking' && negative ? -1 : 1) * (balance ?? 0) });
      toast(
        result.refreshFailed
          ? {
              message: `${isCard ? 'Cartão criado' : 'Conta criada'}. Não foi possível atualizar a lista agora.`,
              actionLabel: 'Atualizar',
              onAction: () => void refresh().catch(() => toast({ message: 'Não foi possível atualizar a lista. A conta já está salva.' })),
            }
          : { message: `${isCard ? 'Cartão criado' : 'Conta criada'} · ${name.trim()}` },
      );
      leave();
    } catch (e) {
      console.warn(isCard ? 'Falha ao criar o cartão' : 'Falha ao criar a conta', e);
      toast({
        message: isCard
          ? `Não foi possível criar o cartão: ${reasonOf(e, 'confira o valor e os números das parcelas.')}`
          : `Não foi possível criar a conta: ${reasonOf(e, 'confira o nome e o saldo.')}`,
      });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const next = () => {
    const problem = newAccountProblem({ card: isCard, name, closing, due, payerId });
    if (problem) {
      toast({ message: problem });
      return;
    }
    if (isCard && step === 1) setStep(2);
    else void save();
  };

  const pending = parcels.reduce((sum, p) => sum + p.cents * (p.count - p.index + 1), 0);

  return (
    <Screen
      header={
        <BackHeader
          title={step === 1 ? 'Nova conta' : 'Novo cartão'}
          subtitle={step === 1 ? 'Contas e cartões' : 'Passo 2 de 2'}
          left={<IconButton icon={X} label={step === 2 ? 'Voltar ao passo 1' : 'Fechar'} onPress={back} />}
        />
      }
      footer={<Button label={isCard ? (step === 1 ? 'Continuar' : 'Criar cartão') : 'Criar conta'} haptic fullWidth loading={saving} onPress={next} />}
    >
      <Reveal>
        {step === 1 ? (
          <>
            <View style={s.block}>
              <SectionHeader title="Que tipo de conta?" />
              <View style={s.grid}>
                {TYPES.map((x) => (
                  <View key={x.kind} style={s.cell}>
                    <OptionTile icon={x.icon} title={x.title} sub={x.sub} selected={kind === x.kind} fill onPress={() => setKind(x.kind)} />
                  </View>
                ))}
              </View>
            </View>
            {!isCard ? (
              <>
                <Card>
                  <View style={s.form}>
                    <Input label="Nome" value={name} onChangeText={setName} placeholder={type.placeholder} maxLength={80} autoComplete="off" />
                    <MoneyField
                      label="Saldo de hoje"
                      cents={balance}
                      onChange={setBalance}
                      allowNegative={kind === 'checking'}
                      negative={kind === 'checking' && negative}
                      onNegativeChange={setNegative}
                    />
                    <View style={s.chips}>
                      {BALANCE_QUICK.map((q) => (
                        <Chip key={q.cents} size="sm" label={q.label} selected={balance === q.cents && !negative} onPress={() => (setBalance(q.cents), setNegative(false))} />
                      ))}
                    </View>
                  </View>
                </Card>
                <InfoNote>O saldo de hoje é o ponto de partida. Daqui em diante, o que você lançar mexe nele; se divergir do banco, use “Ajustar saldo”.</InfoNote>
              </>
            ) : (
              <Card>
                <View style={s.form}>
                  <Input label="Nome" value={name} onChangeText={setName} placeholder={type.placeholder} maxLength={80} autoComplete="off" />
                  <View style={s.pair}>
                    <View style={s.flex}>
                      <DayField label="Fecha no dia" value={closing} onChange={setClosing} />
                    </View>
                    <View style={s.flex}>
                      <DayField label="Vence no dia" value={due} onChange={setDue} />
                    </View>
                  </View>
                  <BestDay text={bestDayText(closing, due)} />
                  <MoneyField label="Limite (opcional, só para mostrar)" cents={limit} onChange={setLimit} />
                  <View style={s.payers}>
                    <Text variant="label" tone="secondary">
                      Conta que paga a fatura
                    </Text>
                    {banks.length === 0 ? (
                      <Text variant="small" tone="tertiary">
                        Cadastre antes a conta que paga a fatura (conta corrente, poupança ou carteira).
                      </Text>
                    ) : (
                      <View style={s.chips}>
                        {banks.map((b) => (
                          <Chip key={b.id} size="sm" label={b.name} selected={payerId === b.id} onPress={() => setPayerPick(b.id)} />
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </Card>
            )}
          </>
        ) : (
          <>
            <View style={s.intro}>
              <Text variant="title" accessibilityRole="header">
                Este cartão já está em uso?
              </Text>
              <Text variant="small" tone="tertiary">
                Trazendo a fatura e as parcelas, o saldo previsto já nasce certo.
              </Text>
            </View>
            <View style={s.block}>
              <OptionCard
                icon={Receipt}
                title="Trazer o que já existe"
                sub="Valor da fatura em aberto e parcelamentos em andamento"
                selected={inUse === 'bring'}
                onPress={() => setInUse('bring')}
              />
              <OptionCard icon={Sparkles} title="Começar do zero" sub="O cartão começa sem fatura nem parcelas" selected={inUse === 'zero'} onPress={() => setInUse('zero')} />
            </View>
            {inUse === 'bring' && (
              <>
                <Card>
                  <MoneyField
                    label="Fatura atual sem as parcelas"
                    cents={openCents}
                    onChange={setOpenCents}
                    hint={parcels.length ? `Com as parcelas atuais, a fatura fica em ${money(openingInvoiceCents(openCents, parcels))}.` : undefined}
                  />
                </Card>
                <View style={s.block}>
                  <SectionHeader
                    title="Parcelamentos em andamento"
                    meta={parcels.length ? `faltam ${money(pending)} · ${pendingInstallments(parcels)} parcelas` : undefined}
                  />
                  {parcels.length > 0 && (
                    <ListGroup>
                      {parcels.map((p) => (
                        <FinanceRow
                          key={p.id}
                          icon={CreditCard}
                          title={p.description}
                          meta={`${money(p.cents)} · parcela ${p.index} de ${p.count} · faltam ${p.count - p.index + 1}`}
                          action={{ label: 'Remover', onPress: () => setParcels((list) => list.filter((x) => x.id !== p.id)) }}
                        />
                      ))}
                    </ListGroup>
                  )}
                  <Button label="Adicionar parcelamento" icon={Plus} variant="secondary" fullWidth onPress={() => setAdding(true)} />
                </View>
              </>
            )}
          </>
        )}
      </Reveal>
      <Sheet visible={adding} onClose={() => setAdding(false)} title="Parcelamento em andamento">
        {/* Cada abertura começa limpa. */}
        {adding && (
          <ParcelForm
            onAdd={(p) => {
              setParcels((list) => [...list, p]);
              setAdding(false);
            }}
          />
        )}
      </Sheet>
    </Screen>
  );
}

function BestDay({ text }: { text: string }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <View style={s.best}>
      <Icon icon={CalendarCheck} size={t.icon.small} color="tonalInk" />
      <Text variant="small" tone="tonal" style={s.flex}>
        {text}
      </Text>
    </View>
  );
}

const numberOrNull = (v: string) => (/^\d+$/.test(v.trim()) ? Number(v.trim()) : null);

function ParcelForm({ onAdd }: { onAdd: (p: Parcel) => void }) {
  const s = useStyles();
  const [description, setDescription] = useState('');
  const [cents, setCents] = useState<number | null>(null);
  const [indexText, setIndexText] = useState('1');
  const [countText, setCountText] = useState('10');
  const [problem, setProblem] = useState<string | null>(null);
  const add = () => {
    const index = numberOrNull(indexText);
    const count = numberOrNull(countText);
    const why = parcelProblem({ description, cents, index, count });
    setProblem(why);
    if (why || cents === null || index === null || count === null) return;
    parcelSeq += 1;
    onAdd({ id: parcelSeq, description: description.trim(), cents, index, count });
  };
  return (
    <View style={s.form}>
      <Input label="O que foi comprado" value={description} onChangeText={setDescription} placeholder="Ex.: Notebook" maxLength={TX_DESCRIPTION_MAX} autoComplete="off" />
      <MoneyField label="Valor da parcela" cents={cents} onChange={setCents} />
      <View style={s.pair}>
        <View style={s.flex}>
          <Input label="Parcela atual" value={indexText} onChangeText={setIndexText} keyboardType="number-pad" inputMode="numeric" maxLength={PARCEL_DIGITS} />
        </View>
        <View style={s.flex}>
          <Input label="Total de parcelas" value={countText} onChangeText={setCountText} keyboardType="number-pad" inputMode="numeric" maxLength={PARCEL_DIGITS} />
        </View>
      </View>
      <InfoNote>A parcela atual é a que está na fatura aberta. As seguintes entram uma por fatura.</InfoNote>
      {/* Espaço do aviso reservado: o botão não pula quando aparece. */}
      <Text variant="small" tone="danger" style={!problem && s.hidden} accessibilityLiveRegion="polite">
        {problem ?? ' '}
      </Text>
      <Button label="Adicionar" icon={Plus} fullWidth onPress={add} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  cell: { flexBasis: '47%', flexGrow: 1, minWidth: 0 },
  form: { gap: t.space[4] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  payers: { gap: t.space[2] },
  intro: { gap: t.space[1], paddingHorizontal: t.space[1] },
  best: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    paddingVertical: t.space[2.5],
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.field,
    backgroundColor: t.colors.highlightSoft,
  },
  hidden: { opacity: 0 },
}));
