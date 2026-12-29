// Investimentos: editar ativo (protótipo Cobalto "Novo ativo", docs/prototipos/redesign-cobalto/s-financas2.js, e a
// busca do protótipo investimentos-v2). O cadastro de ativo novo é o assistente em etapas (AssetWizardScreen).
// Ordem: tipo em chips com ícone (com movimentos, só entre os de mesma cotação); ação e FII pelo código da B3
// (conferido: visto verde, nome e preço de hoje), cripto pela moeda, o resto manual; detalhes opcionais; botão fixo.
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
import { CircleCheck, Info } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { LinkedNotesField, useLinkedNotes } from '@/features/links';
import { BackHeader, Button, Chip, EmptyState, Icon, Input, Reveal, Screen, Text, makeStyles, useTheme, useToast } from '@/shared/ui';

import { AssetTermsFields } from '../components/AssetTermsFields';
import { termsFields, termsOfAsset, termsOk } from '../components/assetTerms';
import { KIND_ICONS } from '../components/assetKindIcons';
import { KIND_ORDER } from '../components/assetWizard';
import { SymbolSearchField } from '../components/SymbolSearchField';
import { initialSuggestions, typedSymbol, typesForKind } from '../components/symbolSearch';
import { useFinance } from '../hooks/FinanceData';
import { useInvestments } from '../hooks/useInvestments';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const KIND_HINTS: Partial<Record<AssetKind, string>> = {
  fixed_income: 'CDB, LCI, LCA',
  funds: 'Fundos e previdência',
};

export function AssetFormScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const snap = useInvestments();
  if (!snap) return <Screen>{null}</Screen>;
  const asset = id ? (snap.assets.find((a) => a.id === id && a.deleted_at === null) ?? null) : null;
  if (!asset) {
    return (
      <Screen header={<BackHeader title="Editar ativo" fallback="/financas/investimentos" />}>
        <EmptyState
          title="Ativo não encontrado"
          mood="pensando"
          message="Este ativo não existe mais."
          actionLabel="Ver investimentos"
          onAction={() => router.replace('/financas/investimentos')}
        />
      </Screen>
    );
  }
  const hasMovements = snap.movements.some((m) => m.asset_id === asset.id);
  const mine = snap.assets.filter((a) => a.deleted_at === null && a.id !== asset.id);
  return <AssetForm key={asset.id} asset={asset} hasMovements={hasMovements} mine={mine} />;
}

function AssetForm({ asset, hasMovements, mine }: { asset: InvestmentAsset; hasMovements: boolean; mine: readonly InvestmentAsset[] }) {
  const { money } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const { repos } = useFinance();

  const [kind, setKind] = useState<AssetKind>(asset.kind);
  const [name, setName] = useState(asset.name);
  const [symbol, setSymbol] = useState(asset.quote_symbol ?? '');
  const [picked, setPicked] = useState<{ name: string; priceCents: number | null } | null>(
    asset.quote_symbol ? { name: asset.name, priceCents: null } : null,
  );
  const [typed, setTyped] = useState(false);
  const [institution, setInstitution] = useState(asset.institution);
  const [notes, setNotes] = useState(asset.notes);
  const [terms, setTerms] = useState(() => termsOfAsset(asset));
  const [saving, setSaving] = useState(false);
  const linked = useLinkedNotes('asset', asset.id);

  const source = quoteSourceOf(kind);
  const auto = source !== null;
  const symbolOk = !auto || SYMBOL_PATTERNS[source].test(symbol);
  const finalName = name.trim() || (auto ? symbol.toUpperCase() : '');
  const ok = finalName.length > 0 && symbolOk && termsOk(kind, terms) && !saving;

  const pickKind = (k: AssetKind) => {
    if (!canChangeKind(asset.kind, k, hasMovements)) return;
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
    if (!name.trim()) setName(m.name.slice(0, ASSET_NAME_MAX));
  };

  const save = async () => {
    if (!ok) return;
    setSaving(true);
    const fields = {
      name: finalName.slice(0, ASSET_NAME_MAX),
      kind,
      institution: institution.trim(),
      notes: notes.trim(),
      quote_symbol: auto ? symbol : null,
      ...termsFields(kind, terms),
    };
    try {
      // Tudo ou nada: as notas vinculadas voltam se o ativo não grava.
      const undo = await linked.apply(asset.id);
      await repos.investments.updateAsset(asset.id, fields).catch(async (e: unknown) => {
        await undo().catch(() => undefined);
        throw e;
      });
      if (router.canGoBack()) router.back();
      toast({ message: 'Ativo atualizado' });
    } catch (e) {
      console.warn('Falha ao salvar o ativo', e);
      toast({ message: 'Não foi possível salvar: confira o tipo, o código e o nome.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen header={<BackHeader title="Editar ativo" fallback={{ pathname: '/financas/investimento/[id]', params: { id: asset.id } }} />} footer={<Button label="Salvar" fullWidth haptic disabled={!ok} loading={saving} onPress={() => void save()} />}>
      <View style={s.form}>
        <View style={s.group}>
          <Text variant="label" tone="tertiary">
            Tipo
          </Text>
          <View style={s.chips}>
            {KIND_ORDER.filter((k) => ASSET_KINDS.includes(k)).map((k) => {
              const allowed = canChangeKind(asset.kind, k, hasMovements);
              return (
                <View key={k} style={!allowed && s.disabled}>
                  <Chip label={ASSET_KIND_LABELS[k]} icon={KIND_ICONS[k]} selected={kind === k} onPress={() => pickKind(k)} />
                </View>
              );
            })}
          </View>
          {KIND_HINTS[kind] && (
            <Text variant="caption" tone="tertiary">
              {KIND_HINTS[kind]}
            </Text>
          )}
          {hasMovements && (
            <Text variant="caption" tone="tertiary">
              Com movimentos, o tipo só troca entre os que têm a mesma forma de cotação.
            </Text>
          )}
        </View>

        {auto ? (
          <View style={s.group}>
            <SymbolSearchField
              key={kind}
              initialText={symbol ? symbol.toUpperCase() : ''}
              types={typesForKind(kind)}
              label={kind === 'crypto' ? 'Moeda (nome ou sigla)' : 'Código na B3 (ou nome)'}
              suggestions={initialSuggestions(kind, mine)}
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
        ) : (
          <View style={s.group}>
            <Input label="Nome" value={name} onChangeText={setName} maxLength={ASSET_NAME_MAX} placeholder="Ex.: Tesouro Selic 2029" />
            <Input label="Instituição (opcional)" value={institution} onChangeText={setInstitution} maxLength={ASSET_INSTITUTION_MAX} placeholder="Ex.: Nubank" />
          </View>
        )}

        {!auto && <AssetTermsFields value={terms} onChange={setTerms} />}

        <View style={s.group}>
          <Text variant="label" tone="tertiary">
            Mais detalhes (opcional)
          </Text>
          {auto && <Input label="Instituição" value={institution} onChangeText={setInstitution} maxLength={ASSET_INSTITUTION_MAX} placeholder="Ex.: corretora" />}
          <Input label="Observação" value={notes} onChangeText={setNotes} maxLength={ASSET_NOTES_MAX} multiline />
          <LinkedNotesField state={linked} />
        </View>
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
  flex: { flex: 1, minWidth: 0 },
}));
