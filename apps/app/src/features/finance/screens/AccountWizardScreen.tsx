// Finanças: "Nova conta ou cartão" guiado (protótipo docs/prototipos/telas-guiadas/s-contas.js, tela conta-nova).
// Uma decisão por etapa: Tipo → Nome → Conta: Saldo de hoje | Cartão: Fatura → Em uso → Revisar → Pronto. A prévia
// no topo (cartão invertido do tema, sem a cor do protótipo: `accounts` não tem cor) muda a cada tecla. Voltar
// (cabeçalho ou Android) volta uma etapa sem perder o que foi digitado. Gravar usa as mesmas ações do formulário antigo.
import { ACCOUNT_NAME_MAX, INSTALLMENTS_MAX, TX_DESCRIPTION_MAX, type Account } from '@glife/domain/finance';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AlertTriangle, Check, CircleCheck, History, Info, Lightbulb, Minus, PackageOpen, Plus, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react-native';

import { goBackOr } from '@/shared/navigation/backNavigation';
import {
  Button,
  Card,
  Chip,
  Icon,
  IconButton,
  Input,
  ListGroup,
  ListItem,
  Reveal,
  SegmentedControl,
  Sheet,
  Tag,
  Text,
  accountHue,
  makeStyles,
  riseIn,
  useReduceMotion,
  useTheme,
  useToast,
} from '@/shared/ui';

import {
  BANK_SHORTCUTS,
  CASH_SHORTCUTS,
  invoiceTimeline,
  nameReady,
  openingInvoiceCents,
  parcelProblem,
  pendingInstallments,
  stepsFor,
  timelineRatio,
  wrapDay,
  type AccountKind,
  type AccountStep,
} from '../components/accountWizard';
import { ACCOUNT_KIND_LABEL, accountIcon } from '../components/categories';
import { failureReason as reasonOf } from '../components/errors';
import { dm, todayIso } from '../components/format';
import { MoneyField } from '../components/ui';
import { OptionCard, OptionTile, ReviewList, SuccessBurst, WizardDoneFooter, WizardNext, WizardShell, WizardTip, WizardTitle, useWizard } from '../components/wizard';
import { useFinance } from '../hooks/FinanceData';
import { useFinanceActions } from '../hooks/useFinanceActions';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const HOME = '/financas';
const PARCEL_DIGITS = String(INSTALLMENTS_MAX).length;
const KIND_ORDER: readonly AccountKind[] = ['checking', 'savings', 'cash', 'credit_card'];
const KIND_INFO: Record<AccountKind, { sub: string; placeholder: string }> = {
  checking: { sub: 'Onde o salário cai e as contas saem', placeholder: 'Ex.: Nubank' },
  savings: { sub: 'Dinheiro guardado que rende', placeholder: 'Ex.: Poupança Caixa' },
  cash: { sub: 'Dinheiro vivo, no bolso ou em casa', placeholder: 'Ex.: Carteira' },
  credit_card: { sub: 'Com fechamento, vencimento e fatura', placeholder: 'Ex.: Nubank Ultravioleta' },
};
const BALANCE_SHORTCUTS = [
  { cents: 0, label: 'Começar com R$ 0' },
  { cents: 10000, label: 'R$ 100' },
  { cents: 50000, label: 'R$ 500' },
  { cents: 100000, label: 'R$ 1.000' },
] as const;
const BALANCE_SIGNS = [
  { value: 'positive', label: 'Saldo positivo' },
  { value: 'negative', label: 'Saldo negativo' },
] as const;
const MISSING: Partial<Record<AccountStep, string>> = {
  name: 'Dê um nome com pelo menos 2 letras',
  invoice: 'Cadastre antes a conta que paga a fatura',
};
const failureReason = (e: unknown) => reasonOf(e, 'confira o valor e os números das parcelas.');

interface Parcel {
  /** só para a lista (chave estável e desfazer); não vai para o banco */
  id: number;
  description: string;
  cents: number;
  index: number;
  count: number;
}

interface Draft {
  kind: AccountKind;
  name: string;
  balanceCents: number | null;
  negative: boolean;
  closing: number;
  due: number;
  limit: number | null;
  payerId: string | null;
  inUse: 'bring' | 'zero';
  openCents: number | null;
  parcels: Parcel[];
}

const emptyDraft = (): Draft => ({
  kind: 'checking',
  name: '',
  balanceCents: null,
  negative: false,
  closing: 3,
  due: 10,
  limit: null,
  payerId: null,
  inUse: 'bring',
  openCents: null,
  parcels: [],
});

type Setter = (patch: Partial<Draft> | ((cur: Draft) => Partial<Draft>)) => void;

let parcelSeq = 0;

export function AccountWizardScreen() {
  // "Adicionar outra" recomeça do zero (estado e etapa).
  const [run, setRun] = useState(0);
  return <AccountWizard key={run} onRestart={() => setRun((n) => n + 1)} />;
}

function AccountWizard({ onRestart }: { onRestart: () => void }) {
  const toast = useToast();
  const today = todayIso();
  const { data, refresh } = useFinance();
  const { createAccount, createCard } = useFinanceActions();
  const { step, direction, go, back } = useWizard<AccountStep>('kind');
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const banks = (data?.accounts ?? []).filter((a) => a.kind !== 'credit_card' && a.deleted_at === null && !a.archived && !a.is_reserve);
  const set: Setter = (patch) => setDraft((cur) => ({ ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) }));
  // Só a conta corrente pode começar negativa (cheque especial).
  // Pagadora guardada que foi arquivada ou apagada não vale mais: cai na primeira conta que pode pagar.
  const payerId = draft.payerId !== null && banks.some((b) => b.id === draft.payerId) ? draft.payerId : (banks[0]?.id ?? null);
  const d: Draft = { ...draft, negative: draft.kind === 'checking' && draft.negative, payerId };
  const isCard = d.kind === 'credit_card';
  const steps = stepsFor(d.kind);
  const payerName = banks.find((b) => b.id === d.payerId)?.name ?? '';
  const ready = (st: AccountStep) => (st === 'name' ? nameReady(d.name) : st === 'invoice' ? d.payerId !== null : true);

  const leave = () => goBackOr(HOME);
  const onBack = () => {
    if (busy.current) return;
    const i = steps.indexOf(step);
    if (i > 0) back(steps[i - 1]!);
    else leave();
  };
  const next = () => {
    const to = steps[steps.indexOf(step) + 1];
    if (to) go(to);
  };

  const save = async () => {
    if (busy.current || !nameReady(d.name)) return;
    if (isCard && !d.payerId) return;
    busy.current = true;
    setSaving(true);
    let refreshFailed = false;
    try {
      if (isCard) {
        try {
          const result = await createCard(
            {
              name: d.name,
              closingDay: d.closing,
              dueDay: d.due,
              limitCents: d.limit,
              payerId: d.payerId!,
              existing:
                d.inUse === 'bring'
                  ? { openCents: d.openCents ?? 0, parcels: d.parcels.map(({ description, cents, index, count }) => ({ description, cents, index, count })) }
                  : null,
            },
            today,
          );
          refreshFailed = result.refreshFailed;
        } catch (e) {
          console.warn('Falha ao criar o cartão', e, (e as { cause?: unknown })?.cause);
          toast({ message: `Não foi possível criar o cartão: ${failureReason(e)}` });
          return;
        }
      } else {
        try {
          const result = await createAccount({ kind: d.kind as Exclude<AccountKind, 'credit_card'>, name: d.name, initialCents: (d.negative ? -1 : 1) * (d.balanceCents ?? 0) });
          refreshFailed = result.refreshFailed;
        } catch (e) {
          console.warn('Falha ao criar a conta', e);
          toast({ message: `Não foi possível criar a conta: ${reasonOf(e, 'confira o nome e o saldo.')}` });
          return;
        }
      }
      go('done');
      if (refreshFailed) toast({
        message: `${isCard ? 'Cartão criado' : 'Conta criada'}. Não foi possível atualizar a lista agora.`,
        actionLabel: 'Atualizar',
        onAction: () => { void refresh().catch(() => toast({ message: 'Não foi possível atualizar a lista. A conta já está salva.' })); },
      });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const footer =
    step === 'done' ? (
      <WizardDoneFooter primary={{ label: 'Ver Finanças', onPress: leave }} secondary={{ label: 'Adicionar outra', onPress: onRestart }} />
    ) : step === 'review' ? (
      <Button label={isCard ? 'Criar cartão' : 'Criar conta'} icon={Check} fullWidth haptic loading={saving} onPress={() => void save()} />
    ) : (
      <WizardNext ready={ready(step)} missing={MISSING[step] ?? ''} onNext={next} />
    );

  return (
    <WizardShell
      title={isCard ? 'Novo cartão' : step === 'kind' ? 'Nova conta ou cartão' : 'Nova conta'}
      total={step === 'done' ? 0 : steps.length}
      current={steps.indexOf(step) + 1}
      stepKey={step}
      direction={direction}
      onBack={onBack}
      locked={saving}
      closeIcon={step === 'kind' || step === 'done'}
      footer={footer}
    >
      {step === 'kind' && <KindStep d={d} set={set} />}
      {step === 'name' && <NameStep d={d} set={set} />}
      {step === 'balance' && <BalanceStep d={d} set={set} />}
      {step === 'invoice' && <InvoiceStep d={d} set={set} today={today} banks={banks} />}
      {step === 'inUse' && <InUseStep d={d} set={set} today={today} />}
      {step === 'review' && <ReviewStep d={d} today={today} payerName={payerName} edit={back} />}
      {step === 'done' && <DoneStep d={d} payerName={payerName} />}
    </WizardShell>
  );
}

// ---------- Prévia ----------

function Preview({ d, large }: { d: Draft; large?: boolean }) {
  const s = useStyles();
  const { money, balance } = useMoneyFormat();
  const name = d.name.trim();
  const sub =
    d.kind === 'credit_card'
      ? `Fecha dia ${d.closing} · vence dia ${d.due}${d.limit ? ` · limite ${money(d.limit)}` : ''}`
      : `Saldo de hoje ${balance((d.negative ? -1 : 1) * (d.balanceCents ?? 0))}`;
  return (
    <View accessible accessibilityLabel={`Prévia: ${name || ACCOUNT_KIND_LABEL[d.kind]}. ${sub}`}>
      <Card tone="inverse" style={[s.preview, large && s.previewLarge]}>
        <View style={s.between}>
          <Icon icon={accountIcon(d.kind)} color="inverseInk" />
          <Text variant="caption" tone="inverseMuted">
            {ACCOUNT_KIND_LABEL[d.kind]}
          </Text>
        </View>
        <View style={s.previewText}>
          <Text variant="title2" tone={name ? 'inverse' : 'inverseMuted'} numberOfLines={1}>
            {name || KIND_INFO[d.kind].placeholder.replace('Ex.: ', '')}
          </Text>
          <Text variant="small" tone="inverseMuted" numeric numberOfLines={1}>
            {sub}
          </Text>
        </View>
      </Card>
    </View>
  );
}

// ---------- 1 · Tipo ----------

function KindStep({ d, set }: { d: Draft; set: Setter }) {
  const s = useStyles();
  // Trocar o tipo recomeça o nome (os atalhos mudam) e os parcelamentos.
  const pick = (kind: AccountKind) => {
    if (kind !== d.kind) set({ kind, name: '', parcels: [] });
  };
  const rows = [KIND_ORDER.slice(0, 2), KIND_ORDER.slice(2)];
  return (
    <>
      <WizardTitle title="O que você quer adicionar?" sub="Contas guardam saldo. O cartão tem fatura e é pago por uma conta." />
      <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel="Tipo">
        {rows.map((row) => (
          <View key={row.join()} style={s.gridRow}>
            {row.map((k) => (
              <View key={k} style={s.cell}>
                <OptionTile
                  fill
                  icon={accountIcon(k)}
                  hue={accountHue[k]}
                  title={ACCOUNT_KIND_LABEL[k]}
                  sub={KIND_INFO[k].sub}
                  selected={d.kind === k}
                  onPress={() => pick(k)}
                />
              </View>
            ))}
          </View>
        ))}
      </View>
      <WizardTip icon={Lightbulb} text="Dica: comece pela conta onde o salário cai. Depois adicione o cartão e diga que ela paga a fatura." />
    </>
  );
}

// ---------- 2 · Nome ----------

function NameStep({ d, set }: { d: Draft; set: Setter }) {
  const s = useStyles();
  const shortcuts = d.kind === 'cash' ? CASH_SHORTCUTS : BANK_SHORTCUTS;
  return (
    <>
      <WizardTitle
        title={d.kind === 'credit_card' ? 'Qual é o cartão?' : 'Como você chama essa conta?'}
        sub="Escolha um banco ou escreva o nome. A prévia mostra como vai aparecer."
      />
      <Preview d={d} />
      <Input
        label="Nome"
        value={d.name}
        onChangeText={(name) => set({ name })}
        placeholder={KIND_INFO[d.kind].placeholder}
        maxLength={ACCOUNT_NAME_MAX}
        autoFocus={!d.name}
        autoComplete="off"
      />
      <View style={s.group}>
        <Text variant="label" tone="tertiary">
          Escolha rápida
        </Text>
        <View style={s.chips}>
          {shortcuts.map((name) => (
            <Chip key={name} size="sm" label={name} selected={d.name.trim() === name} onPress={() => set({ name })} />
          ))}
        </View>
      </View>
    </>
  );
}

// ---------- 3 · Saldo (conta) ----------

function BalanceStep({ d, set }: { d: Draft; set: Setter }) {
  const s = useStyles();
  const cash = d.kind === 'cash';
  const checking = d.kind === 'checking';
  return (
    <>
      <WizardTitle
        title={cash ? 'Quanto tem na carteira?' : 'Quanto tem nela hoje?'}
        sub={cash ? 'Conte o dinheiro e informe o total.' : 'Use o saldo que o app do banco mostra agora. Dá para corrigir depois.'}
      />
      <Preview d={d} />
      {checking && <SegmentedControl
        label="Sinal do saldo"
        shape="block"
        options={BALANCE_SIGNS}
        value={d.negative ? 'negative' : 'positive'}
        onChange={(value) => set({ negative: value === 'negative' })}
      />}
      <MoneyField
        label="Saldo de hoje"
        large
        cents={d.balanceCents}
        onChange={(balanceCents) => set({ balanceCents })}
        allowNegative={checking}
        negative={d.negative}
        onNegativeChange={checking ? (negative) => set({ negative }) : undefined}
        hint={checking && d.negative ? 'Informe quanto está usando do cheque especial.' : undefined}
      />
      <View style={s.chips}>
        {BALANCE_SHORTCUTS.map((b) => (
          <Chip
            key={b.cents}
            size="sm"
            numeric
            label={b.label}
            selected={d.balanceCents === b.cents && !d.negative}
            onPress={() => set({ balanceCents: b.cents, negative: false })}
          />
        ))}
      </View>
      <WizardTip icon={Info} text="O saldo inicial não é entrada nem gasto: não mexe no orçamento do mês." />
    </>
  );
}

// ---------- 3 · Fatura (cartão) ----------

function InvoiceStep({ d, set, today, banks }: { d: Draft; set: Setter; today: string; banks: readonly Account[] }) {
  const s = useStyles();
  const t = useTheme();
  return (
    <>
      <WizardTitle title="Como é a fatura?" sub="Os dias estão no app do banco, na tela da fatura." />
      <Preview d={d} />
      <View style={s.pair}>
        <DayCard label="Fecha no dia" value={d.closing} onChange={(closing) => set({ closing })} />
        <DayCard label="Vence no dia" value={d.due} onChange={(due) => set({ due })} />
      </View>
      <InvoiceTimeline today={today} closing={d.closing} due={d.due} />
      <MoneyField label="Limite (opcional, só para mostrar)" cents={d.limit} onChange={(limit) => set({ limit })} />
      <View style={s.group}>
        <Text variant="label" tone="tertiary">
          Conta que paga a fatura
        </Text>
        {banks.length === 0 ? (
          <View style={s.inline}>
            <Icon icon={AlertTriangle} size={t.icon.small} color="warning" />
            <Text variant="small" tone="warning" style={s.flex}>
              Cadastre antes a conta que paga a fatura (conta corrente, poupança ou carteira).
            </Text>
          </View>
        ) : (
          <View style={s.chips}>
            {banks.map((b) => (
              <Chip key={b.id} label={b.name} icon={accountIcon(b.kind)} selected={d.payerId === b.id} onPress={() => set({ payerId: b.id })} />
            ))}
          </View>
        )}
      </View>
      <WizardTip icon={Info} text="No vencimento, a fatura aparece como previsto nessa conta. A compra no cartão conta no orçamento do mês em que a fatura vence." />
    </>
  );
}

/** Dia do mês com − e +; depois do 31 vem o 1. O número novo entra do lado do toque. */
function DayCard({ label, value, onChange }: { label: string; value: number; onChange: (day: number) => void }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const [dir, setDir] = useState<1 | -1>(1);
  const step = (delta: 1 | -1) => {
    setDir(delta);
    onChange(wrapDay(value, delta));
  };
  const lower = label.toLowerCase();
  return (
    <Card padding="tight" gap={t.space[2]} style={s.flex}>
      <Text variant="caption" tone="tertiary" align="center">
        {label}
      </Text>
      <View style={s.dayRow}>
        <IconButton icon={Minus} label={`Diminuir ${lower}`} variant="soft" size={t.size.iconButtonSmall} onPress={() => step(-1)} />
        <View style={s.dayValue} accessibilityLiveRegion="polite">
          <Animated.View key={value} entering={reduceMotion ? undefined : riseIn(dir * t.space[2], t.motion.standard)}>
            <Text variant="title" numeric align="center" accessibilityLabel={`${label} ${value}`}>
              {value}
            </Text>
          </Animated.View>
        </View>
        <IconButton icon={Plus} label={`Aumentar ${lower}`} variant="soft" size={t.size.iconButtonSmall} onPress={() => step(1)} />
      </View>
    </Card>
  );
}

/** Próxima fatura: barra Hoje → Fecha → Vence (calculada pelo domain), melhor dia de compra e até quando entra. */
function InvoiceTimeline({ today, closing, due }: { today: string; closing: number; due: number }) {
  const s = useStyles();
  const t = useTheme();
  const reduceMotion = useReduceMotion();
  const tl = invoiceTimeline(today, closing, due);
  const ratio = timelineRatio(today, tl.closingDate, tl.dueDate);
  // Fatura entre o fechamento e o vencimento: compra de hoje já vai para a seguinte.
  const closed = tl.closingDate <= today;
  const [width, setWidth] = useState(0);
  const k = useSharedValue(ratio);
  const [a, b, c, e] = t.easing.standard;
  useEffect(() => {
    k.set(reduceMotion ? ratio : withTiming(ratio, { duration: t.motion.emphasis, easing: Easing.bezier(a, b, c, e) }));
  }, [ratio, k, reduceMotion, t.motion.emphasis, a, b, c, e]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: k.get() }] }));
  const dot = useAnimatedStyle(() => ({ transform: [{ translateX: k.get() * width }] }));
  const legend = [
    { label: 'Hoje', date: today, style: s.dotToday },
    { label: 'Fecha', date: tl.closingDate, style: s.dotClosing },
    { label: `Vence (fatura de ${tl.monthName})`, date: tl.dueDate, style: s.dotDue },
  ];
  return (
    <Card gap={t.space[3.5]}>
      <View style={s.timelineHead}>
        <Text variant="emphasis">Próxima fatura</Text>
        <Tag label={`Melhor dia de compra: ${closing}`} tone="success" icon={Sparkles} />
      </View>
      <View style={s.track} onLayout={(ev) => setWidth(ev.nativeEvent.layout.width)} accessible={false} importantForAccessibility="no-hide-descendants">
        <Animated.View style={[s.trackFill, fill]} />
        <View style={[s.dot, s.dotToday, s.dotStart]} />
        <Animated.View style={[s.dot, s.dotClosing, s.dotStart, dot]} />
        <View style={[s.dot, s.dotDue, s.dotEnd]} />
      </View>
      <View style={s.group}>
        {legend.map((l) => (
          <View key={l.label} style={s.inline}>
            <View style={[s.legendDot, l.style]} />
            <Text variant="small" style={s.flex}>
              {l.label}
            </Text>
            <Text variant="item" numeric>
              {dm(l.date)}
            </Text>
          </View>
        ))}
      </View>
      <Text variant="small" tone="secondary">
        {closed
          ? `Esta fatura já fechou em ${dm(tl.closingDate)}: compras de hoje vão para a seguinte.`
          : `Compras até ${dm(tl.lastPurchase)} entram nesta fatura. A partir do dia ${closing}, vão para a seguinte.`}
      </Text>
    </Card>
  );
}

// ---------- 4 · Cartão em uso ----------

function InUseStep({ d, set, today }: { d: Draft; set: Setter; today: string }) {
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { money } = useMoneyFormat();
  const [adding, setAdding] = useState(false);
  const { monthName } = invoiceTimeline(today, d.closing, d.due);
  const pending = pendingInstallments(d.parcels);

  const remove = (item: Parcel) => {
    const at = d.parcels.indexOf(item);
    set((cur) => ({ parcels: cur.parcels.filter((p) => p.id !== item.id) }));
    toast({
      message: 'Parcelamento removido',
      icon: Trash2,
      actionLabel: 'Desfazer',
      // Volta para o mesmo lugar (ou o fim, se a lista encolheu), sem duplicar.
      onAction: () =>
        set((cur) => {
          if (cur.parcels.some((p) => p.id === item.id)) return {};
          const i = Math.min(Math.max(at, 0), cur.parcels.length);
          return { parcels: [...cur.parcels.slice(0, i), item, ...cur.parcels.slice(i)] };
        }),
    });
  };

  return (
    <>
      <WizardTitle title="Este cartão já está em uso?" sub="Assim a primeira fatura já nasce com o valor certo." />
      <View style={s.list} accessibilityRole="radiogroup" accessibilityLabel="Cartão em uso">
        <OptionCard
          icon={History}
          hue={accountHue.credit_card}
          title="Trazer o que já existe"
          sub="Fatura em aberto e parcelamentos em andamento"
          selected={d.inUse === 'bring'}
          onPress={() => set({ inUse: 'bring' })}
        />
        <OptionCard
          icon={Sparkles}
          hue={accountHue.credit_card}
          title="Começar do zero"
          sub="Só o que você lançar daqui para frente"
          selected={d.inUse === 'zero'}
          onPress={() => set({ inUse: 'zero' })}
        />
      </View>
      {d.inUse === 'bring' ? (
        <Reveal key="bring">
          <MoneyField
            label="Fatura sem as parcelas"
            cents={d.openCents}
            onChange={(openCents) => set({ openCents })}
            hint={`Exclua as parcelas que informar abaixo. Ex.: fatura de R$ 500 com parcela de R$ 100: informe R$ 400. Entra como saldo anterior em ${monthName}.`}
          />
          <View style={s.group}>
            <Text variant="label" tone="tertiary">
              Parcelamentos em andamento
            </Text>
            {d.parcels.length > 0 ? (
              <ListGroup>
                {d.parcels.map((p) => (
                  <ListItem
                    key={p.id}
                    animated
                    icon={ShoppingBag}
                    hue={accountHue.credit_card}
                    title={p.description}
                    subtitle={`${money(p.cents)} · parcela ${p.index} de ${p.count} · faltam ${p.count - p.index + 1}`}
                    trailing={
                      <IconButton icon={X} label={`Remover ${p.description}`} variant="soft" size={t.size.iconButtonSmall} color="textTertiary" onPress={() => remove(p)} />
                    }
                  />
                ))}
              </ListGroup>
            ) : (
              <View style={s.inline}>
                <Icon icon={PackageOpen} size={t.icon.small} color="textTertiary" />
                <Text variant="small" tone="tertiary" style={s.flex}>
                  Nenhum parcelamento. Se não tiver, pode seguir.
                </Text>
              </View>
            )}
            <Button label="Adicionar parcelamento" variant="secondary" icon={Plus} onPress={() => setAdding(true)} />
            <WizardTip icon={Info} text="Informe o valor da parcela, não o total. A Glife cria só as parcelas que faltam, cada uma na fatura certa." />
            {pending > 0 && (
              <Text variant="small" tone="secondary" numeric>
                {`Serão lançadas ${pending} ${pending === 1 ? 'parcela' : 'parcelas'}, uma por fatura, a partir da de ${monthName}. As parcelas já pagas não entram.`}
              </Text>
            )}
          </View>
        </Reveal>
      ) : (
        <Reveal key="zero">
          <WizardTip icon={CircleCheck} text={`A primeira fatura será a de ${monthName}, com o que você lançar a partir de hoje.`} />
        </Reveal>
      )}
      <ParcelSheet
        visible={adding}
        onClose={() => setAdding(false)}
        onAdd={(p) => {
          set((cur) => ({ parcels: [...cur.parcels, p] }));
          setAdding(false);
          toast({ message: 'Parcelamento adicionado', icon: Plus });
        }}
      />
    </>
  );
}

const numberOrNull = (text: string) => (text.replace(/\D/g, '') === '' ? null : Number(text.replace(/\D/g, '')));

function ParcelSheet({ visible, onClose, onAdd }: { visible: boolean; onClose: () => void; onAdd: (p: Parcel) => void }) {
  return (
    <Sheet visible={visible} onClose={onClose} title="Parcelamento em andamento">
      {/* Cada abertura começa limpa. */}
      {visible && <ParcelForm onAdd={onAdd} />}
    </Sheet>
  );
}

function ParcelForm({ onAdd }: { onAdd: (p: Parcel) => void }) {
  const s = useStyles();
  const t = useTheme();
  const [description, setDescription] = useState('');
  const [cents, setCents] = useState<number | null>(null);
  const [indexText, setIndexText] = useState('1');
  const [countText, setCountText] = useState('10');
  const [problem, setProblem] = useState<string | null>(null);
  const index = numberOrNull(indexText);
  const count = numberOrNull(countText);
  const add = () => {
    const why = parcelProblem({ description, cents, index, count });
    setProblem(why);
    if (why || cents === null || index === null || count === null) return;
    parcelSeq += 1;
    onAdd({ id: parcelSeq, description: description.trim(), cents, index, count });
  };
  return (
    <View style={s.sheetBody}>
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
      <View style={s.inline}>
        <Icon icon={Info} size={t.icon.small} color="textTertiary" />
        <Text variant="caption" tone="tertiary" style={s.flex}>
          A parcela atual é a que está na fatura aberta. As seguintes entram uma por fatura.
        </Text>
      </View>
      {/* Espaço do aviso reservado: o botão não pula quando aparece. */}
      <Text variant="small" tone="danger" style={!problem && s.hidden} accessibilityLiveRegion="polite">
        {problem ?? ' '}
      </Text>
      <Button label="Adicionar" icon={Plus} fullWidth onPress={add} />
    </View>
  );
}

// ---------- Revisar ----------

function ReviewStep({ d, today, payerName, edit }: { d: Draft; today: string; payerName: string; edit: (step: AccountStep) => void }) {
  const { money, balance } = useMoneyFormat();
  const isCard = d.kind === 'credit_card';
  const tl = isCard ? invoiceTimeline(today, d.closing, d.due) : null;
  const toInvoice = () => edit('invoice');
  const parcels = d.parcels.length;
  const rows = [
    { label: 'Tipo', value: ACCOUNT_KIND_LABEL[d.kind], onEdit: () => edit('kind') },
    { label: 'Nome', value: d.name.trim(), onEdit: () => edit('name') },
    ...(!isCard ? [{ label: 'Saldo de hoje', value: balance((d.negative ? -1 : 1) * (d.balanceCents ?? 0)), onEdit: () => edit('balance') }] : []),
    ...(tl
      ? [
          { label: 'Fecha / vence', value: `Dia ${d.closing} / dia ${d.due}`, onEdit: toInvoice },
          { label: 'Próxima fatura', value: `Fecha ${dm(tl.closingDate)} · vence ${dm(tl.dueDate)}`, onEdit: toInvoice },
          ...(d.limit ? [{ label: 'Limite', value: money(d.limit), onEdit: toInvoice }] : []),
          { label: 'Paga pela', value: payerName, onEdit: toInvoice },
          {
            label: 'Em uso',
            value:
              d.inUse === 'zero'
                ? 'Começar do zero'
                : `Primeira fatura ${money(openingInvoiceCents(d.openCents, d.parcels))} · ${parcels ? `${parcels} ${parcels === 1 ? 'parcelamento' : 'parcelamentos'}` : 'sem parcelamentos'}`,
            onEdit: () => edit('inUse'),
          },
        ]
      : []),
  ];
  return (
    <>
      <WizardTitle title="Tudo certo?" sub="Toque no lápis para corrigir qualquer item." />
      <Preview d={d} />
      <ReviewList rows={rows} />
    </>
  );
}

// ---------- Pronto ----------

function DoneStep({ d, payerName }: { d: Draft; payerName: string }) {
  const t = useTheme();
  const isCard = d.kind === 'credit_card';
  return (
    <>
      <SuccessBurst
        title={`${d.name.trim()} está em Finanças`}
        sub={isCard ? `As compras vão para a fatura certa e ela aparece como previsto em ${payerName}.` : 'O saldo já entra no total de Finanças e na tela Hoje.'}
      />
      <Reveal delay={t.motion.emphasis}>
        <Preview d={d} large />
      </Reveal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space[2] },
  group: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
  hidden: { opacity: t.opacity.hidden },
  grid: { gap: t.space[2.5] },
  gridRow: { flexDirection: 'row', gap: t.space[2.5] },
  cell: { flex: 1, minWidth: 0 },
  preview: { aspectRatio: t.size.previewRatio, justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  previewLarge: { aspectRatio: t.size.previewRatioLarge },
  previewText: { gap: t.space[0.5] },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  dayValue: { flex: 1, minWidth: 0, alignItems: 'center', overflow: 'hidden' },
  timelineHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: t.space[2] },
  track: {
    height: t.size.track,
    marginHorizontal: t.size.timelineDot / 2,
    marginVertical: t.space[2],
    borderRadius: t.radius.full,
    backgroundColor: t.colors.track,
    justifyContent: 'center',
  },
  trackFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    right: 0,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    transformOrigin: 'left center',
  },
  dot: {
    position: 'absolute',
    width: t.size.timelineDot,
    height: t.size.timelineDot,
    borderRadius: t.radius.full,
    borderWidth: t.size.timelineDotRing,
    borderColor: t.colors.card,
  },
  dotStart: { left: -t.size.timelineDot / 2 },
  dotEnd: { right: -t.size.timelineDot / 2 },
  dotToday: { backgroundColor: t.colors.textTertiary },
  dotClosing: { backgroundColor: t.colors.accent },
  dotDue: { backgroundColor: t.colors.warning },
  legendDot: { width: t.size.legendSwatch, height: t.size.legendSwatch, borderRadius: t.radius.full },
  sheetBody: { gap: t.space[3] },
}));
