// Investimentos: "Novo ativo" guiado (protótipo docs/prototipos/telas-guiadas/s-investimentos.js, tela cadastro-ativo).
// Uma decisão por etapa: Tipo → Ativo (busca na B3/cripto ou nome, nos manuais) → Quanto você tem ("Estou comprando
// agora" sai de uma conta; "Já tenho" só entra na carteira) → Revisar → Pronto. Voltar (cabeçalho ou Android) volta uma
// etapa sem perder o que foi digitado. Vindo do mercado (?symbol=&type=&name=) começa em "Quanto"; ?kind= começa no Ativo.
import {
  ASSET_INSTITUTION_MAX,
  ASSET_KINDS,
  ASSET_NAME_MAX,
  ASSET_NOTES_MAX,
  QTY_SCALE,
  accountBalance,
  quoteSourceOf,
  type Account,
  type AssetKind,
  type InvestmentAsset,
} from '@glife/domain/finance';
import type { MarketItem } from '@glife/domain/quotes';
import { router, useLocalSearchParams } from 'expo-router';
import { AlertTriangle, Check, CircleCheck, Info, Radio as RadioIcon, Repeat, ShieldCheck, Sparkles, Wallet } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { LinkedNotesField, useLinkedNotes } from '@/features/links';
import { parseDateInput } from '@/shared/lib/calendarInput';
import { goBackOr } from '@/shared/navigation/backNavigation';
import { AIInsight, Button, Card, Chip, DateInput, Icon, Input, ModuleIcon, Reveal, SegmentedControl, Text, assetHue, makeStyles, useTheme, useToast } from '@/shared/ui';

import { KIND_ICONS } from '../components/assetKindIcons';
import {
  ASSET_STEPS,
  KIND_INFO,
  KIND_ORDER,
  balanceAfter,
  changeAssetKind,
  clearPickedAsset,
  emptyDraft,
  firstMovement,
  incompleteAssetStep,
  isAuto,
  missingMessage,
  pickMarketAsset,
  stepReady,
  totalCents,
  type AssetDraft,
  type AssetMode,
  type AssetStep,
} from '../components/assetWizard';
import { AssetTermsFields } from '../components/AssetTermsFields';
import { EMPTY_TERMS, termsFields, termsOk, type AssetTerms } from '../components/assetTerms';
import { accountIcon } from '../components/categories';
import { failureReason } from '../components/errors';
import { todayIso } from '../components/format';
import { assetTitle, parseQuantity, quantityText } from '../components/investmentFormat';
import { SymbolSearchField } from '../components/SymbolSearchField';
import { initialSuggestions, kindForMarketType, ownedAsset, typedSymbol, typesForKind } from '../components/symbolSearch';
import { MoneyField, useCountUp } from '../components/ui';
import { OptionCard, QuoteBadge, ReviewList, SuccessBurst, WizardDoneFooter, WizardNext, WizardShell, WizardTip, WizardTitle, useWizard } from '../components/wizard';
import { useFinance } from '../hooks/FinanceData';
import { useInvestments } from '../hooks/useInvestments';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const PANEL = '/financas/investimentos';
/** Volta ao painel já com a folha de metas aberta (o painel lê `metas=1` e limpa o parâmetro). */
const openTargets = () => router.dismissTo({ pathname: PANEL, params: { metas: '1' } });
const NEXT: Partial<Record<AssetStep, AssetStep>> = { kind: 'asset', asset: 'amount', amount: 'review' };
const PREV: Partial<Record<AssetStep, AssetStep>> = { asset: 'kind', amount: 'asset', review: 'amount' };
const SOURCE_NAME = { brapi: 'B3 (via brapi)', coingecko: 'CoinGecko' } as const;
const MODES = [
  { value: 'buying', label: 'Estou comprando agora' },
  { value: 'holding', label: 'Já tenho' },
] as const;

export function AssetWizardScreen() {
  const params = useLocalSearchParams<{ symbol?: string; type?: string; name?: string; price?: string; kind?: string }>();
  const snap = useInvestments();
  // "Adicionar outro" recomeça do zero (estado, notas vinculadas e etapa), sem o ativo vindo do mercado.
  const [run, setRun] = useState(0);
  const mine = (snap?.assets ?? []).filter((a) => a.deleted_at === null);
  const start = run === 0 ? startFromParams(params) : { draft: emptyDraft(), step: 'kind' as const };
  return <AssetWizard key={run} start={start} mine={mine} onRestart={() => setRun((n) => n + 1)} />;
}

/** Código que você já tem não vira outro ativo: abre o existente direto no aporte. */
function useOpenOwned() {
  const toast = useToast();
  return (asset: InvestmentAsset) => {
    toast({ message: `Você já tem ${assetTitle(asset)}. Registre a compra como aporte.` });
    router.replace({ pathname: '/financas/investimento/[id]', params: { id: asset.id, action: 'contribution' } });
  };
}

function startFromParams(p: { symbol?: string; type?: string; name?: string; price?: string; kind?: string }): { draft: AssetDraft; step: AssetStep } {
  const draft = emptyDraft();
  if (p.symbol && (p.type === 'stock' || p.type === 'reit' || p.type === 'crypto')) {
    const name = (p.name ?? '').slice(0, ASSET_NAME_MAX);
    // Preço do dia que o mercado já mostrava (centavos); inválido ou ausente = sem preço (a cotação chega depois).
    const price = p.price && /^\d{1,12}$/.test(p.price) && Number(p.price) > 0 ? Number(p.price) : null;
    return {
      draft: { ...draft, kind: kindForMarketType(p.type), symbol: p.symbol, pickedName: name || p.symbol.toUpperCase(), name, priceCents: price, unitPriceCents: price },
      step: 'amount',
    };
  }
  const kind = ASSET_KINDS.find((k) => k === p.kind);
  if (kind) return { draft: { ...draft, kind }, step: 'asset' };
  return { draft, step: 'kind' };
}

function AssetWizard({ start, mine, onRestart }: { start: { draft: AssetDraft; step: AssetStep }; mine: readonly InvestmentAsset[]; onRestart: () => void }) {
  const toast = useToast();
  const openOwned = useOpenOwned();
  const today = todayIso();
  const { repos, data } = useFinance();
  const { step, direction, go, back } = useWizard<AssetStep>(start.step);
  const [draft, setDraft] = useState<AssetDraft>(start.draft);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState(EMPTY_TERMS);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const linked = useLinkedNotes('asset', undefined);

  const banks = (data?.accounts ?? []).filter((a) => a.kind !== 'credit_card' && a.deleted_at === null && !a.archived);
  // Sem conta para tirar o dinheiro, o aporte só pode entrar como "Já tenho".
  const noBanks = data !== null && banks.length === 0;
  // Conta guardada que foi arquivada ou apagada não vale mais: volta a pedir a escolha.
  const accountId = draft.accountId !== null && banks.some((b) => b.id === draft.accountId) ? draft.accountId : null;
  const d: AssetDraft = noBanks ? { ...draft, accountId, mode: 'holding' } : { ...draft, accountId };
  const set = (patch: Partial<AssetDraft>) => setDraft((cur) => ({ ...cur, ...patch }));
  const balanceOf = (id: string | null) => {
    const a = id && data ? banks.find((b) => b.id === id) : undefined;
    return a && data ? { name: a.name, cents: accountBalance(a, data.transactions, data.flows) } : null;
  };

  const auto = isAuto(d.kind);
  const finalName = (d.name.trim() || d.symbol.toUpperCase()).slice(0, ASSET_NAME_MAX);
  const leave = () => goBackOr(PANEL);
  const onBack = () => {
    if (busy.current) return;
    const prev = PREV[step];
    if (prev) back(prev);
    else leave();
  };
  const next = () => {
    const to = NEXT[step];
    // Guarda a origem que a pessoa conferiu em Quanto, inclusive "Já tenho" quando não havia contas.
    if (step === 'amount') set({ mode: d.mode, accountId: d.accountId });
    if (to) go(to);
  };

  const save = async () => {
    if (busy.current || !d.kind) return;
    const owned = auto && d.symbol ? ownedAsset(mine, quoteSourceOf(d.kind)!, d.symbol) : null;
    if (owned) return openOwned(owned);
    const incomplete = incompleteAssetStep(draft, banks.map((b) => b.id));
    if (incomplete) {
      back(incomplete);
      toast({ message: incomplete === 'amount' && draft.mode === 'buying' && accountId === null
        ? 'A conta escolhida não está mais disponível. Confira de onde sai o dinheiro.'
        : missingMessage(incomplete, d) });
      return;
    }
    if (!termsOk(d.kind, terms)) {
      toast({ message: 'Confira a data de vencimento.' });
      return;
    }
    busy.current = true;
    setSaving(true);
    const fields = { name: finalName, kind: d.kind, institution: d.institution.trim(), notes: notes.trim(), quote_symbol: auto ? d.symbol : null, ...termsFields(d.kind, terms) };
    try {
      let created: InvestmentAsset;
      try {
        created = await repos.investments.createAsset(fields, firstMovement(d));
      } catch (e) {
        console.warn('Falha ao salvar o ativo', e);
        toast({ message: `Não foi possível salvar o ativo: ${failureReason(e, 'confira o código, as cotas, o preço e a conta.')}` });
        return;
      }
      // Tudo ou nada: se as notas vinculadas não gravam, o ativo (e o aporte) saem junto.
      try {
        await linked.apply(created.id);
      } catch (e) {
        console.warn('Falha ao vincular as notas do ativo', e);
        await repos.investments.removeAsset(created.id).catch((undo: unknown) => console.warn('Falha ao desfazer o ativo', undo));
        toast({ message: `Não foi possível vincular as notas, então o ativo não foi salvo: ${failureReason(e)}` });
        return;
      }
      go('done');
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const index = ASSET_STEPS.indexOf(step);
  const footer =
    step === 'done' ? (
      <WizardDoneFooter primary={{ label: 'Ver meu painel', onPress: leave }} secondary={{ label: 'Adicionar outro', onPress: onRestart }} />
    ) : step === 'review' ? (
      <Button label="Adicionar à carteira" icon={Check} fullWidth haptic loading={saving} onPress={() => void save()} />
    ) : (
      <WizardNext label={step === 'amount' ? 'Revisar' : 'Continuar'} ready={stepReady(step, d)} missing={missingMessage(step, d)} onNext={next} />
    );

  return (
    <WizardShell
      title="Novo ativo"
      total={step === 'done' ? 0 : ASSET_STEPS.length}
      current={index + 1}
      stepKey={step}
      direction={direction}
      onBack={onBack}
      locked={saving}
      closeIcon={step === 'kind' || step === 'done'}
      footer={footer}
    >
      {step === 'kind' && <KindStep d={d} set={set} />}
      {step === 'asset' && <AssetStepView d={d} set={set} mine={mine} />}
      {step === 'amount' && <AmountStep d={d} set={set} banks={banks} noBanks={noBanks} balanceOf={balanceOf} />}
      {step === 'review' && (
        <ReviewStep d={d} finalName={finalName} today={today} balanceOf={balanceOf} edit={back} notes={notes} setNotes={setNotes} terms={terms} setTerms={setTerms} linked={linked} />
      )}
      {step === 'done' && <DoneStep d={d} finalName={finalName} />}
    </WizardShell>
  );
}

type Setter = (patch: Partial<AssetDraft>) => void;
type BalanceOf = (id: string | null) => { name: string; cents: number } | null;

// ---------- 1 · Tipo ----------

function KindStep({ d, set }: { d: AssetDraft; set: Setter }) {
  const s = useStyles();
  const pick = (k: AssetKind) => {
    set(changeAssetKind(d, k));
  };
  return (
    <>
      <WizardTitle title="O que você quer cadastrar?" sub="Escolha o tipo. Dá para mudar depois." />
      <View style={s.list} accessibilityRole="radiogroup" accessibilityLabel="Tipo de ativo">
        <Reveal>
          {KIND_ORDER.map((k) => (
            <OptionCard
              key={k}
              icon={KIND_ICONS[k]}
              hue={assetHue[k]}
              title={KIND_INFO[k].title}
              sub={KIND_INFO[k].sub}
              right={<QuoteBadge auto={isAuto(k)} />}
              selected={d.kind === k}
              onPress={() => pick(k)}
            />
          ))}
        </Reveal>
      </View>
      <WizardTip icon={Info} text="Automático: a Glife busca a cotação sozinha, a cada 30 minutos. Manual: você atualiza o valor quando quiser." />
    </>
  );
}

// ---------- 2 · Ativo ----------

/** Rótulo do ativo automático: código na B3; cripto, o nome da moeda (o código é o id do CoinGecko). */
const symbolLabel = (d: AssetDraft) => (d.kind === 'crypto' ? (d.pickedName ?? d.symbol) : d.symbol.toUpperCase());

function AssetStepView({ d, set, mine }: { d: AssetDraft; set: Setter; mine: readonly InvestmentAsset[] }) {
  const kind = d.kind!;
  const info = KIND_INFO[kind];
  if (!isAuto(kind)) return <ManualAsset d={d} set={set} />;
  return (
    <>
      <WizardTitle
        title={`Qual ${info.target}?`}
        sub={kind === 'crypto' ? 'Digite o nome ou a sigla da moeda.' : 'Digite o código ou parte do nome. O preço do dia aparece na hora.'}
      />
      {d.pickedName !== null ? <PickedCard d={d} set={set} /> : <AutoSearch d={d} set={set} mine={mine} />}
    </>
  );
}

function AutoSearch({ d, set, mine }: { d: AssetDraft; set: Setter; mine: readonly InvestmentAsset[] }) {
  const s = useStyles();
  const t = useTheme();
  const kind = d.kind!;
  const source = quoteSourceOf(kind)!;
  const openOwned = useOpenOwned();
  const pick = (m: MarketItem) => {
    const owned = ownedAsset(mine, source, m.symbol);
    if (owned) openOwned(owned);
    else set(pickMarketAsset(d, m));
  };
  return (
    <View style={s.group}>
      <SymbolSearchField
        key={kind}
        initialText={d.symbol ? d.symbol.toUpperCase() : ''}
        types={typesForKind(kind)}
        label={kind === 'crypto' ? 'Moeda (nome ou sigla)' : 'Código na B3 (ou nome)'}
        suggestions={initialSuggestions(kind, mine)}
        autoFocus
        onPick={pick}
        onType={(text) => set({ ...clearPickedAsset(d), symbol: typedSymbol(text, source) ?? '' })}
      />
      {d.symbol ? (
        <View style={s.inline}>
          <Icon icon={Info} size={t.icon.small} color="textTertiary" />
          <Text variant="small" tone="secondary" style={s.flex}>
            {`${d.symbol} digitado: a cotação confere depois de salvar`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function PickedCard({ d, set }: { d: AssetDraft; set: Setter }) {
  const s = useStyles();
  const t = useTheme();
  const { money } = useMoneyFormat();
  const kind = d.kind!;
  const source = quoteSourceOf(kind)!;
  return (
    <Reveal>
      <Card gap={t.space[3]} style={s.picked}>
        <View style={s.inline}>
          <ModuleIcon icon={KIND_ICONS[kind]} hue={assetHue[kind]} />
          <View style={s.flex}>
            <Text variant="emphasis" numberOfLines={1}>
              {symbolLabel(d)}
            </Text>
            <Text variant="small" tone="tertiary" numberOfLines={2}>
              {d.pickedName}
            </Text>
          </View>
          <Icon icon={CircleCheck} color="success" />
        </View>
        {d.priceCents !== null ? (
          <View style={s.group}>
            <Text variant="title2" numeric>
              {money(d.priceCents)}
            </Text>
            <View style={s.inline}>
              <Icon icon={RadioIcon} size={t.icon.small} color="textTertiary" />
              <Text variant="caption" tone="tertiary" style={s.flex}>{`Preço do dia · ${SOURCE_NAME[source]}`}</Text>
            </View>
          </View>
        ) : (
          <Text variant="caption" tone="tertiary">
            Sem preço do dia agora: a cotação chega depois de salvar (até 30 min).
          </Text>
        )}
        <Button
          label={`Trocar ${KIND_INFO[kind].target}`}
          variant="ghost"
          size="sm"
          icon={Repeat}
          onPress={() => set(clearPickedAsset(d))}
        />
      </Card>
    </Reveal>
  );
}

function ManualAsset({ d, set }: { d: AssetDraft; set: Setter }) {
  const s = useStyles();
  const info = KIND_INFO[d.kind!];
  return (
    <>
      <WizardTitle title="Como você chama esse investimento?" sub={`Um nome que você reconheça na lista. ${info.title} não tem cotação automática.`} />
      <Input label="Nome" value={d.name} onChangeText={(name) => set({ name })} maxLength={ASSET_NAME_MAX} placeholder={info.placeholder} autoFocus />
      {info.suggestions && (
        <View style={s.group}>
          <Text variant="label" tone="tertiary">
            Sugestões
          </Text>
          <View style={s.chips}>
            {info.suggestions.map((name) => (
              <Chip key={name} size="sm" icon={Sparkles} label={name} selected={d.name === name} onPress={() => set({ name })} />
            ))}
          </View>
        </View>
      )}
      <Input
        label="Instituição (opcional)"
        value={d.institution}
        onChangeText={(institution) => set({ institution })}
        maxLength={ASSET_INSTITUTION_MAX}
        placeholder="Ex.: Nubank"
      />
    </>
  );
}

// ---------- 3 · Quanto ----------

function AmountStep({
  d,
  set,
  banks,
  noBanks,
  balanceOf,
}: {
  d: AssetDraft;
  set: Setter;
  banks: readonly Account[];
  noBanks: boolean;
  balanceOf: BalanceOf;
}) {
  const s = useStyles();
  const t = useTheme();
  const { money, balance } = useMoneyFormat();
  const auto = isAuto(d.kind);
  const holding = d.mode === 'holding';
  const total = totalCents(d);
  const shown = useCountUp(total);
  const qty = parseQuantity(d.qtyText);
  const from = balanceOf(d.accountId);
  const after = from ? balanceAfter(from.cents, d) : null;
  return (
    <>
      <WizardTitle title="Quanto você tem?" sub={auto ? [symbolLabel(d), d.kind === 'crypto' ? null : d.pickedName].filter(Boolean).join(' · ') : d.name.trim()} />
      {noBanks ? (
        <WizardTip icon={Info} text="Você ainda não tem conta cadastrada: o valor entra só na carteira, sem mexer em saldo." />
      ) : (
        <SegmentedControl<AssetMode> label="Como entra na carteira" shape="block" options={MODES} value={d.mode} onChange={(mode) => set({ mode })} />
      )}

      {auto ? (
        <>
          <Input
            label={d.kind === 'crypto' ? 'Quantidade' : 'Cotas'}
            value={d.qtyText}
            onChangeText={(qtyText) => set({ qtyText })}
            keyboardType="decimal-pad"
            inputMode="decimal"
            invalid={d.qtyText.trim() !== '' && qty === null}
          />
          <MoneyField label={holding ? 'Preço médio pago' : 'Preço pago por cota'} cents={d.unitPriceCents} onChange={(unitPriceCents) => set({ unitPriceCents })} />
          {d.priceCents !== null && d.unitPriceCents !== d.priceCents && (
            <Button label={`Usar o preço de hoje (${money(d.priceCents)})`} variant="ghost" size="sm" icon={RadioIcon} onPress={() => set({ unitPriceCents: d.priceCents })} />
          )}
          <Card tone="tonal" gap={t.space[1]} style={s.total}>
            <Text variant="small" tone="secondary" align="center">
              {holding ? 'Valor na carteira' : 'Total do aporte'}
            </Text>
            <Text variant="big" numeric align="center" adjustsFontSizeToFit numberOfLines={1}>
              {money(shown)}
            </Text>
            <Text variant="caption" tone="tertiary" numeric align="center">
              {`${qty !== null ? quantityText(qty) : '0'} × ${money(d.unitPriceCents ?? 0)}`}
            </Text>
          </Card>
        </>
      ) : holding ? (
        <>
          <MoneyField label="Quanto você aplicou" cents={d.investedCents} onChange={(investedCents) => set({ investedCents })} />
          <MoneyField label="Quanto vale hoje (opcional)" cents={d.currentCents} onChange={(currentCents) => set({ currentCents })} />
        </>
      ) : (
        <MoneyField label="Quanto vai aplicar" cents={d.investedCents} onChange={(investedCents) => set({ investedCents })} />
      )}

      <DateInput label="Data da compra" value={d.purchaseDateText} onChange={(purchaseDateText) => set({ purchaseDateText })} error={parseDateInput(d.purchaseDateText) ? undefined : 'Informe uma data válida'} />

      {holding ? (
        !noBanks && (
          <WizardTip icon={Info} text={`Não mexe no saldo das suas contas: entra só na carteira${auto ? ', com o preço médio informado' : ''}.`} />
        )
      ) : (
        <View style={s.group}>
          <Text variant="label" tone="tertiary">
            Sai de
          </Text>
          <View style={s.chips}>
            {banks.map((b) => (
              <Chip key={b.id} label={b.name} icon={accountIcon(b.kind)} selected={d.accountId === b.id} onPress={() => set({ accountId: b.id })} />
            ))}
          </View>
          {from && after ? (
            <View style={s.inline}>
              <Icon icon={after.negative ? AlertTriangle : Info} size={t.icon.small} color={after.negative ? 'warning' : 'textTertiary'} />
              <Text variant="caption" tone={after.negative ? 'warning' : 'tertiary'} numeric style={s.flex}>
                {after.negative
                  ? `Saldo de ${from.name}: ${balance(from.cents)}. Faltam ${money(after.after)}; a conta fica negativa.`
                  : `Saldo de ${from.name}: ${balance(from.cents)} → fica ${balance(after.after)}. Sai como "Investimento": não é gasto nem entra no orçamento.`}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </>
  );
}

// ---------- 4 · Revisar ----------

function ReviewStep({
  d,
  finalName,
  today,
  balanceOf,
  edit,
  notes,
  setNotes,
  terms,
  setTerms,
  linked,
}: {
  d: AssetDraft;
  finalName: string;
  today: string;
  balanceOf: BalanceOf;
  edit: (step: AssetStep) => void;
  notes: string;
  setNotes: (v: string) => void;
  terms: AssetTerms;
  setTerms: (t: AssetTerms) => void;
  linked: ReturnType<typeof useLinkedNotes>;
}) {
  const s = useStyles();
  const t = useTheme();
  const { money } = useMoneyFormat();
  const kind = d.kind!;
  const auto = isAuto(kind);
  const holding = d.mode === 'holding';
  const total = totalCents(d);
  const qty = parseQuantity(d.qtyText) ?? 0;
  const from = holding ? null : balanceOf(d.accountId);
  const source = quoteSourceOf(kind);
  const toAsset = () => edit('asset');
  const toAmount = () => edit('amount');
  const rows = [
    auto ? { label: 'Ativo', value: [symbolLabel(d), kind === 'crypto' ? null : d.pickedName].filter(Boolean).join(' · '), onEdit: toAsset } : { label: 'Nome', value: finalName, onEdit: toAsset },
    { label: 'Tipo', value: KIND_INFO[kind].title, onEdit: () => edit('kind') },
    ...(auto
      ? [
          { label: 'Quantidade', value: kind === 'crypto' ? quantityText(qty) : `${quantityText(qty)} ${qty === QTY_SCALE ? 'cota' : 'cotas'}`, onEdit: toAmount },
          { label: holding ? 'Preço médio pago' : 'Preço pago por cota', value: money(d.unitPriceCents ?? 0), onEdit: toAmount },
        ]
      : d.institution.trim()
        ? [{ label: 'Instituição', value: d.institution.trim(), onEdit: toAsset }]
        : []),
    { label: holding ? 'Valor na carteira' : 'Total do aporte', value: money(total), onEdit: toAmount },
    ...(!auto && holding && d.currentCents ? [{ label: 'Valor de hoje', value: money(d.currentCents), onEdit: toAmount }] : []),
    { label: holding ? 'Origem' : 'Sai de', value: holding ? 'Sem movimentar conta' : (from?.name ?? ''), onEdit: toAmount },
    { label: 'Data da compra', value: `${parseDateInput(d.purchaseDateText) === today ? 'Hoje, ' : ''}${d.purchaseDateText}`, onEdit: toAmount },
    { label: 'Cotação', value: source ? `Automática · ${SOURCE_NAME[source]}` : 'Manual · você atualiza' },
  ];
  const short = from ? balanceAfter(from.cents, d) : null;
  return (
    <>
      <WizardTitle title="Confira antes de salvar" sub="Toque no lápis para corrigir qualquer item." />
      <View style={s.inline}>
        <ModuleIcon icon={KIND_ICONS[kind]} hue={assetHue[kind]} size="lg" />
        <View style={[s.flex, s.group]}>
          <Text variant="emphasis">{finalName}</Text>
          <QuoteBadge auto={auto} />
        </View>
      </View>
      <ReviewList rows={rows} />
      {from && (
        <WizardTip
          icon={Wallet}
          text={`${money(total)} sai de ${from.name} como "Investimento". Não é gasto e não entra no orçamento.${
            short?.negative ? ` O saldo não cobre: a conta fica negativa em ${money(short.after)}.` : ''
          }`}
        />
      )}
      {!auto && <AssetTermsFields value={terms} onChange={setTerms} />}
      <Input label="Observação (opcional)" value={notes} onChangeText={setNotes} maxLength={ASSET_NOTES_MAX} multiline />
      <LinkedNotesField state={linked} />
      <View style={s.inline}>
        <Icon icon={ShieldCheck} size={t.icon.small} color="textTertiary" />
        <Text variant="caption" tone="tertiary" style={s.flex}>
          Os números ajudam a acompanhar. Não são recomendação de compra ou venda.
        </Text>
      </View>
    </>
  );
}

// ---------- Pronto ----------

function DoneStep({ d, finalName }: { d: AssetDraft; finalName: string }) {
  const s = useStyles();
  const t = useTheme();
  const { money } = useMoneyFormat();
  const kind = d.kind!;
  const shown = useCountUp(totalCents(d));
  return (
    <>
      <SuccessBurst
        title={`${finalName} está na sua carteira`}
        sub={isAuto(kind) ? 'A cotação se atualiza sozinha a cada 30 minutos.' : 'Atualize o valor quando quiser, pelo detalhe do ativo.'}
      />
      <Reveal delay={t.motion.emphasis}>
        <Card>
          <View style={s.inline}>
            <ModuleIcon icon={KIND_ICONS[kind]} hue={assetHue[kind]} />
            <View style={s.flex}>
              <Text variant="item" numberOfLines={1}>
                {finalName}
              </Text>
              <Text variant="caption" tone="tertiary">
                {KIND_INFO[kind].title}
              </Text>
            </View>
            <Text variant="amount" numeric>
              {money(shown)}
            </Text>
          </View>
        </Card>
        <AIInsight
          text="Seu painel já mostra patrimônio e como a carteira está dividida. Quer definir metas por tipo?"
          actionLabel="Definir metas"
          onAction={openTargets}
        />
      </Reveal>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space[2] },
  group: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  inline: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
  picked: { borderWidth: t.size.selectedRing, borderColor: t.colors.accent },
  total: { alignItems: 'center', paddingVertical: t.space[5] },
}));
