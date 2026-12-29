// Folhas da tela Investimentos: metas por classe, ranking da carteira e do mercado e leitura da carteira.
import {
  ALLOCATION_GROUPS,
  ALLOCATION_LABELS,
  PORTFOLIO_QUESTIONS,
  portfolioInsight,
  rankBySinceBuy,
  type Portfolio,
  type EmergencyReserve,
  type PortfolioQuestion,
  type Targets,
} from '@glife/domain/finance';
import type { MarketItem, MarketType } from '@glife/domain/quotes';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';

import { errorText } from '@/shared/lib/errorText';
import { Button, Chip, Input, SegmentedControl, Sheet, Text, makeStyles, useToast } from '@/shared/ui';

import { useMoneyFormat } from '../hooks/useMoneyFormat';
import { useMarketRank } from '../hooks/useMarket';
import { RankBars, type RankRow } from './charts/RankBars';
import { InsightBlocks } from './InsightBlocks';
import { assetTitle, pctSigned } from './investmentFormat';
import { MARKET_METRICS, MARKET_TYPES_UI, marketQuery, readTargetsForm, targetsToForm, type MarketMetric, type TargetsForm } from './investmentPanel';
import { resultTone } from './investmentRows';

// ---------- Metas ----------

export function TargetsSheet({ visible, targets, onClose, onSave }: { visible: boolean; targets: Targets | null; onClose: () => void; onSave: (t: Targets) => Promise<void> }) {
  const s = useStyles();
  const toast = useToast();
  const [form, setForm] = useState<TargetsForm>(() => targetsToForm(targets));
  const [saving, setSaving] = useState(false);
  const [openedWith, setOpenedWith] = useState<boolean>(visible);
  if (visible !== openedWith) {
    setOpenedWith(visible);
    if (visible) setForm(targetsToForm(targets));
  }
  const { sum, targets: valid } = readTargetsForm(form);
  const save = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      await onSave(valid);
      toast({ message: 'Metas salvas' });
      onClose();
    } catch (e) {
      toast({ message: `Metas não salvas: ${errorText(e)}` });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Metas por tipo" subtitle="Quanto da carteira você quer em cada tipo, em %.">
      <View style={s.grid}>
        {ALLOCATION_GROUPS.map((g) => (
          <View key={g} style={s.cell}>
            <Input label={ALLOCATION_LABELS[g]} value={form[g]} keyboardType="number-pad" maxLength={3} onChangeText={(v) => setForm((f) => ({ ...f, [g]: v.replace(/\D/g, '') }))} />
          </View>
        ))}
      </View>
      <Text variant="small" tone={sum === 100 ? 'success' : 'warning'} numeric style={s.sum}>
        {sum === 100 ? 'Soma: 100%' : `Soma: ${sum}% · precisa dar 100%`}
      </Text>
      <Button label="Salvar metas" fullWidth haptic disabled={!valid} loading={saving} onPress={() => void save()} />
    </Sheet>
  );
}

// ---------- Ranking ----------

function RankingCard({ portfolio: p, onOpenAsset, onOpenMarket }: { portfolio: Portfolio; onOpenAsset: (id: string) => void; onOpenMarket: (item: MarketItem) => void }) {
  const s = useStyles();
  const { signed, toneOf } = useMoneyFormat();
  const [scope, setScope] = useState<'mine' | 'market'>('mine');
  const mine: RankRow[] = useMemo(
    () =>
      rankBySinceBuy(p).map((r) => ({
        key: r.asset.id,
        title: assetTitle(r.asset),
        subtitle: signed(r.result),
        value: r.pct,
        label: pctSigned(r.pct),
        tone: toneOf(resultTone(r.result), 'tertiary'),
      })),
    [p, signed, toneOf],
  );
  return (
    <View style={s.gap14}>
      <View style={s.head}>
        <Text variant="label" tone="tertiary">
          Ranking
        </Text>
        <SegmentedControl
          label="Ranking de"
          shape="pill"
          options={[
            { value: 'mine', label: 'Minha carteira' },
            { value: 'market', label: 'Mercado' },
          ]}
          value={scope}
          onChange={setScope}
        />
      </View>
      {scope === 'mine' ? (
        <>
          <Text variant="caption" tone="tertiary">
            Quanto cada ativo rendeu desde que você comprou
          </Text>
          <RankBars rows={mine} diverging numbered onPress={onOpenAsset} />
        </>
      ) : (
        <MarketRanking onOpen={onOpenMarket} />
      )}
    </View>
  );
}

/** Carteira vazia: o ranking do mercado sozinho, para explorar antes do primeiro ativo. */
export function MarketRankingCard({ onOpenMarket, title = 'Mercado agora' }: { onOpenMarket: (item: MarketItem) => void; title?: string }) {
  const s = useStyles();
  return (
    <View style={s.gap14}>
      <Text variant="label" tone="tertiary">
        {title}
      </Text>
      <Text variant="caption" tone="tertiary">
        Toque num ativo para cadastrar já com o código e o preço de hoje
      </Text>
      <MarketRanking onOpen={onOpenMarket} />
    </View>
  );
}

const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });

function MarketRanking({ onOpen }: { onOpen: (item: MarketItem) => void }) {
  const s = useStyles();
  const [metric, setMetric] = useState<MarketMetric>('up_day');
  const [type, setType] = useState<MarketType>('stock');
  const q = marketQuery(metric, type);
  const { items, status } = useMarketRank(q.source, q.sort, q.type);
  const value = (m: MarketItem) => (metric === 'volume' ? (m.volume ?? 0) : metric === 'up_30d' ? (m.change30d ?? 0) : metric === 'up_1y' ? (m.change1y ?? 0) : (m.changeDay ?? 0));
  const rows: RankRow[] = items.map((m) => ({
    key: `${m.source}:${m.symbol}`,
    title: m.ticker,
    subtitle: m.name,
    value: value(m),
    label: metric === 'volume' ? compact.format(value(m)) : pctSigned(value(m) / 100),
    tone: metric === 'volume' ? 'primary' : value(m) < 0 ? 'danger' : 'success',
  }));
  const cryptoOnly = metric === 'up_30d' || metric === 'up_1y';
  return (
    <View style={s.gap12}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll} contentContainerStyle={s.chips}>
        {MARKET_METRICS.map((m) => (
          <Chip key={m.value} label={m.label} size="sm" selected={metric === m.value} onPress={() => setMetric(m.value)} />
        ))}
      </ScrollView>
      {!cryptoOnly && (
        <View style={s.chipsWrap}>
          {MARKET_TYPES_UI.map((m) => (
            <Chip key={m.value} label={m.label} size="sm" selected={type === m.value} onPress={() => setType(m.value)} />
          ))}
        </View>
      )}
      {status === 'loading' ? (
        <Text variant="small" tone="tertiary">
          Buscando o mercado…
        </Text>
      ) : status === 'offline' ? (
        <Text variant="small" tone="tertiary">
          Sem conexão: o ranking do mercado volta quando a internet voltar.
        </Text>
      ) : status === 'empty' ? (
        <Text variant="small" tone="tertiary">
          A lista do mercado não está disponível agora.
        </Text>
      ) : (
        <RankBars rows={rows} numbered onPress={(key) => onOpen(items.find((m) => `${m.source}:${m.symbol}` === key)!)} />
      )}
      <Text variant="caption" tone="tertiary">
        Dados do período, com atraso de até 30 min. Ranking não é recomendação.
      </Text>
    </View>
  );
}

// ---------- Leitura da carteira ----------

/** Perguntas prontas e a resposta embaixo, na mesma folha. */
export function InsightSheet({ visible, initial, portfolio, targets, reserve, onClose, children }: { visible: boolean; initial: PortfolioQuestion; portfolio: Portfolio; targets: Targets | null; reserve: EmergencyReserve | null; onClose: () => void; /** atalhos depois da resposta */ children?: ReactNode }) {
  const s = useStyles();
  const { money } = useMoneyFormat();
  const [question, setQuestion] = useState(initial);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setQuestion(initial);
  }
  return (
    <Sheet visible={visible} onClose={onClose} title="Leitura dos números" subtitle="Respostas com os dados da sua carteira.">
      <ScrollView style={s.sheetScroll} contentContainerStyle={s.gap14}>
        <View style={s.chipsWrap}>
          {PORTFOLIO_QUESTIONS.map(([q, label]) => (
            <Chip key={q} label={label} size="sm" selected={question === q} onPress={() => setQuestion(q)} />
          ))}
        </View>
        <InsightBlocks blocks={portfolioInsight(question, { portfolio, targets, money, reserve, titleOf: assetTitle })} />
        {children}
      </ScrollView>
    </Sheet>
  );
}

export function RankingSheet({ visible, onClose, ...card }: { visible: boolean; onClose: () => void; portfolio: Portfolio; onOpenAsset: (id: string) => void; onOpenMarket: (item: MarketItem) => void }) {
  const s = useStyles();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <ScrollView style={s.sheetScroll}>
        <RankingCard {...card} />
      </ScrollView>
    </Sheet>
  );
}

const useStyles = makeStyles((t) => ({
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  gap12: { gap: t.space[3] },
  gap14: { gap: t.space[3.5] },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: t.space[2] },
  chipScroll: { flexGrow: 0 },
  chips: { gap: t.space[2], paddingRight: t.space[2] },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -t.space[1.5] },
  cell: { width: '50%', paddingHorizontal: t.space[1.5], paddingBottom: t.space[3] },
  sum: { marginBottom: t.space[3] },
}));
