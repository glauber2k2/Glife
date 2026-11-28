// Investimentos: novo e editar ativo (protótipo Cobalto "Novo ativo", docs/prototipos/redesign-cobalto/s-financas2.js,
// e a busca do protótipo investimentos-v2). Ordem: tipo em chips com ícone; ação e FII pelo código da B3 (conferido:
// visto verde, nome e preço de hoje), cripto pela moeda, o resto manual; "Registrar o primeiro aporte" com cotas e
// preço pago (ou valor aplicado, nos manuais) saindo de uma conta; detalhes opcionais no fim; botão fixo no rodapé.
import {
  ASSET_INSTITUTION_MAX,
  ASSET_KINDS,
  ASSET_KIND_LABELS,
  ASSET_NAME_MAX,
  ASSET_NOTES_MAX,
  canChangeKind,
  quoteSourceOf,
  type AssetKind,
  type InvestmentAsset,
} from '@glife/domain/finance';
import { SYMBOL_PATTERNS, type MarketItem } from '@glife/domain/quotes';
import { router, useLocalSearchParams } from 'expo-router';
import {
  Banknote,
  Bitcoin,
  Building2,
  ChartCandlestick,
  CircleCheck,
  CircleDot,
  Info,
  Landmark,
  PiggyBank,
  Shield,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { LinkedNotesField, useLinkedNotes } from '@/features/links';
import { BackHeader, Button, Card, Chip, Icon, Input, Reveal, Screen, Switch, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { accountIcon } from '../components/categories';
import { dm, todayIso } from '../components/format';
import { parseQuantity, pctSigned } from '../components/investmentFormat';
import { SymbolSearchField } from '../components/SymbolSearchField';
import { initialSuggestions, kindForMarketType, totalAtPrice, typedSymbol, typesForKind } from '../components/symbolSearch';
import { MoneyField, SwitchRow } from '../components/ui';
import { useFinance } from '../hooks/FinanceData';
import { useInvestments } from '../hooks/useInvestments';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

/** Ordem do protótipo: Tesouro, renda fixa, ações, FIIs, cripto, fundos/previdência, poupança, outro. */
const KIND_ORDER: readonly AssetKind[] = ['treasury', 'fixed_income', 'stocks', 'reits', 'crypto', 'funds', 'savings', 'other'];
const KIND_ICONS: Record<AssetKind, LucideIcon> = {
  treasury: Landmark,
  fixed_income: Banknote,
  stocks: ChartCandlestick,
  reits: Building2,
  crypto: Bitcoin,
  funds: Shield,
  savings: PiggyBank,
  other: CircleDot,
};
const KIND_HINTS: Partial<Record<AssetKind, string>> = {
  fixed_income: 'CDB, LCI, LCA',
  funds: 'Fundos e previdência',
};

export function AssetFormScreen() {
  const { id, symbol: presetSymbol, type: presetType, name: presetName } = useLocalSearchParams<{ id?: string; symbol?: string; type?: string; name?: string }>();
  const snap = useInvestments();
  if (id && !snap) return <Screen>{null}</Screen>;
  const asset = id ? (snap?.assets.find((a) => a.id === id) ?? null) : null;
  const hasMovements = !!asset && !!snap?.movements.some((m) => m.asset_id === asset.id);
  const preset =
    !asset && presetSymbol && (presetType === 'stock' || presetType === 'reit' || presetType === 'crypto')
      ? { symbol: presetSymbol, kind: kindForMarketType(presetType), name: presetName ?? '' }
      : null;
  const mine = (snap?.assets ?? []).filter((a) => a.deleted_at === null && a.id !== asset?.id);
  return <AssetForm key={asset?.id ?? 'novo'} asset={asset} hasMovements={hasMovements} preset={preset} mine={mine} />;
}

function AssetForm({
  asset,
  hasMovements,
  preset,
  mine,
}: {
  asset: InvestmentAsset | null;
  hasMovements: boolean;
  preset: { symbol: string; kind: AssetKind; name: string } | null;
  mine: readonly InvestmentAsset[];
}) {
  const { money, signed } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const today = todayIso();
  const { repos, data } = useFinance();
  const banks = (data?.accounts ?? []).filter((a) => a.kind !== 'credit_card' && !a.archived);

  const [kind, setKind] = useState<AssetKind | null>(asset?.kind ?? preset?.kind ?? null);
  const [name, setName] = useState(asset?.name ?? preset?.name ?? '');
  const [symbol, setSymbol] = useState(asset?.quote_symbol ?? preset?.symbol ?? '');
  const [picked, setPicked] = useState<{ name: string; priceCents: number | null } | null>(
    preset ? { name: preset.name, priceCents: null } : asset?.quote_symbol ? { name: asset.name, priceCents: null } : null,
  );
  const [typed, setTyped] = useState(false);
  const [institution, setInstitution] = useState(asset?.institution ?? '');
  const [notes, setNotes] = useState(asset?.notes ?? '');
  const [register, setRegister] = useState(true);
  const [qtyText, setQtyText] = useState('');
  const [unitPrice, setUnitPrice] = useState<number | null>(null);
  const [invested, setInvested] = useState<number | null>(null);
  const [currentValue, setCurrentValue] = useState<number | null>(null);
  const [fromAccount, setFromAccount] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const linked = useLinkedNotes('asset', asset?.id);

  const source = kind ? quoteSourceOf(kind) : null;
  const auto = source !== null;
  const symbolOk = !auto || SYMBOL_PATTERNS[source].test(symbol);
  const qty = parseQuantity(qtyText);
  const autoTotal = auto ? totalAtPrice(qty, unitPrice !== null ? unitPrice * 1e6 : null) : null;
  const opening = !asset && register;
  const openingOk = !opening || (auto ? autoTotal !== null && autoTotal > 0 : (invested ?? 0) > 0);
  const finalName = name.trim() || (auto ? symbol.toUpperCase() : '');
  const ok = kind !== null && finalName.length > 0 && symbolOk && openingOk && !saving;

  const pickKind = (k: AssetKind) => {
    if (asset && !canChangeKind(asset.kind, k, hasMovements)) return;
    if (quoteSourceOf(k) !== source) {
      setSymbol('');
      setPicked(null);
      setTyped(false);
    }
    setKind(k);
  };

  const pickSymbol = (m: MarketItem) => {
    const priceCents = m.priceE8 !== null ? Math.round(m.priceE8 / 1e6) : null;
    setSymbol(m.symbol);
    setPicked({ name: m.name, priceCents });
    setTyped(false);
    if (!asset || !name.trim()) setName(m.name.slice(0, ASSET_NAME_MAX));
    if (priceCents !== null && unitPrice === null) setUnitPrice(priceCents);
  };

  const save = async () => {
    if (!kind || !ok) return;
    setSaving(true);
    const fields = { name: finalName.slice(0, ASSET_NAME_MAX), kind, institution: institution.trim(), notes: notes.trim(), quote_symbol: auto ? symbol : null };
    try {
      if (asset) {
        // Tudo ou nada: as notas vinculadas voltam se o ativo não grava.
        const undo = await linked.apply(asset.id);
        await repos.investments.updateAsset(asset.id, fields).catch(async (e: unknown) => {
          await undo().catch(() => undefined);
          throw e;
        });
        if (router.canGoBack()) router.back();
        toast({ message: 'Ativo atualizado' });
      } else {
        const first = opening
          ? auto
            ? { investedCents: autoTotal!, quantity: qty!, date: today, accountId: fromAccount }
            : { investedCents: invested ?? 0, currentCents: currentValue ?? undefined, date: today, accountId: fromAccount }
          : undefined;
        const created = await repos.investments.createAsset(fields, first);
        await linked.apply(created.id).catch(async (e: unknown) => {
          await repos.investments.removeAsset(created.id).catch(() => undefined);
          throw e;
        });
        toast({ message: 'Ativo salvo' });
        router.replace({ pathname: '/financas/investimento/[id]', params: { id: created.id } });
      }
    } catch (e) {
      console.warn('Falha ao salvar o ativo', e);
      toast({ message: 'Não foi possível salvar: confira o código, as cotas, o preço e a conta.' });
    } finally {
      setSaving(false);
    }
  };

  const openingHint = (() => {
    const from = fromAccount ? banks.find((b) => b.id === fromAccount)?.name : null;
    const leave = from ? ` Sai de ${from} como "Investimento".` : ' Não mexe no saldo de nenhuma conta.';
    if (auto) return autoTotal ? `Aporte de ${money(autoTotal)} em ${dm(today)}.${leave}` : `Vira o primeiro aporte, com data de hoje.${leave}`;
    const inv = invested ?? 0;
    const cur = currentValue ?? 0;
    if (inv <= 0) return `Vira o primeiro aporte, com data de hoje.${leave}`;
    return `Aporte de ${money(inv)} em ${dm(today)}${cur > 0 ? `; valor de hoje ${money(cur)}, resultado ${signed(cur - inv)} (${pctSigned((cur - inv) / inv)})` : ''}.${leave}`;
  })();

  return (
    <Screen
      footer={<Button label={asset ? 'Salvar' : 'Adicionar ativo'} fullWidth haptic disabled={!ok} loading={saving} onPress={() => void save()} />}
    >
      <BackHeader title={asset ? 'Editar ativo' : 'Novo ativo'} fallback={asset ? { pathname: '/financas/investimento/[id]', params: { id: asset.id } } : '/financas/investimentos'} />
      <View style={s.form}>
        <View style={s.group}>
          <Text variant="label" tone="tertiary">
            Tipo
          </Text>
          <View style={s.chips}>
            {KIND_ORDER.filter((k) => ASSET_KINDS.includes(k)).map((k) => {
              const allowed = !asset || canChangeKind(asset.kind, k, hasMovements);
              return (
                <View key={k} style={!allowed && s.disabled}>
                  <Chip label={ASSET_KIND_LABELS[k]} icon={KIND_ICONS[k]} selected={kind === k} onPress={() => pickKind(k)} />
                </View>
              );
            })}
          </View>
          {kind && KIND_HINTS[kind] && (
            <Text variant="caption" tone="tertiary">
              {KIND_HINTS[kind]}
            </Text>
          )}
          {asset && hasMovements && (
            <Text variant="caption" tone="tertiary">
              Com movimentos, o tipo só troca entre os que têm a mesma forma de cotação.
            </Text>
          )}
        </View>

        {kind && auto && (
          <View style={s.group}>
            <SymbolSearchField
              key={kind}
              initialText={symbol ? symbol.toUpperCase() : ''}
              types={typesForKind(kind)}
              label={kind === 'crypto' ? 'Moeda (nome ou sigla)' : 'Código na B3 (ou nome)'}
              suggestions={initialSuggestions(kind, mine)}
              autoFocus={!asset && !preset}
              onPick={pickSymbol}
              onType={(text) => {
                const code = typedSymbol(text, source);
                setSymbol(code ?? '');
                setPicked(null);
                setTyped(!!code);
              }}
            />
            {symbol && (picked || typed) ? (
              <Reveal>
                <View style={s.confirm}>
                  <Icon icon={typed ? Info : CircleCheck} size={t.icon.small} color={typed ? 'textTertiary' : 'success'} />
                  <Text variant="small" tone="secondary" numeric style={s.flex}>
                    {typed
                      ? `${symbol} digitado: a cotação confere depois de salvar`
                      : `${picked!.name}${picked!.priceCents !== null ? ` · ${money(picked!.priceCents)} hoje` : ''}`}
                  </Text>
                </View>
              </Reveal>
            ) : null}
            <Input label="Nome no Glife" value={name} onChangeText={setName} maxLength={ASSET_NAME_MAX} placeholder={symbol ? symbol.toUpperCase() : 'Preenche ao escolher'} />
          </View>
        )}

        {kind && !auto && (
          <View style={s.group}>
            <Input label="Nome" value={name} onChangeText={setName} maxLength={ASSET_NAME_MAX} autoFocus={!asset} placeholder="Ex.: Tesouro Selic 2029" />
            <Input label="Instituição (opcional)" value={institution} onChangeText={setInstitution} maxLength={ASSET_INSTITUTION_MAX} placeholder="Ex.: Nubank" />
          </View>
        )}

        {kind && !asset && (
          <Card>
            <SwitchRow
              title="Registrar o primeiro aporte"
              sub={'Sai de uma conta como "Investimento"'}
              control={<Switch value={register} onChange={setRegister} label="Registrar o primeiro aporte" />}
            />
            {register && (
              <View style={s.group}>
                {auto ? (
                  <View style={s.pair}>
                    <View style={s.flex}>
                      <Input
                        label={kind === 'crypto' ? 'Quantidade' : 'Cotas'}
                        value={qtyText}
                        onChangeText={setQtyText}
                        keyboardType="decimal-pad"
                        inputMode="decimal"
                        invalid={qtyText.trim() !== '' && qty === null}
                      />
                    </View>
                    <View style={s.flex}>
                      <MoneyField label="Preço pago" cents={unitPrice} onChange={setUnitPrice} />
                    </View>
                  </View>
                ) : (
                  <>
                    <MoneyField label="Valor aplicado" cents={invested} onChange={setInvested} />
                    <MoneyField label="Valor de hoje (opcional)" cents={currentValue} onChange={setCurrentValue} />
                  </>
                )}
                <Text variant="label" tone="tertiary">
                  Sai de
                </Text>
                <View style={s.chips}>
                  {banks.map((b) => (
                    <Chip key={b.id} size="sm" label={b.name} icon={accountIcon(b.kind)} selected={fromAccount === b.id} onPress={() => setFromAccount(b.id)} />
                  ))}
                  <Chip size="sm" label="Nenhuma (já investido)" selected={fromAccount === null} onPress={() => setFromAccount(null)} />
                </View>
                <Text variant="caption" tone="tertiary" numeric>
                  {openingHint}
                </Text>
              </View>
            )}
          </Card>
        )}

        {kind && (
          <View style={s.group}>
            <Text variant="label" tone="tertiary">
              Mais detalhes (opcional)
            </Text>
            {auto && <Input label="Instituição" value={institution} onChangeText={setInstitution} maxLength={ASSET_INSTITUTION_MAX} placeholder="Ex.: corretora" />}
            <Input label="Observação" value={notes} onChangeText={setNotes} maxLength={ASSET_NOTES_MAX} multiline />
            <LinkedNotesField state={linked} />
          </View>
        )}

        {!kind && (
          <Text variant="small" tone="tertiary">
            Escolha o tipo: ação, FII e cripto atualizam sozinhos pela cotação; os outros você atualiza à mão.
          </Text>
        )}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space[5], paddingTop: t.space[2] },
  group: { gap: t.space[2] + t.space[0.5] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  disabled: { opacity: t.opacity.faint },
  confirm: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
}));
