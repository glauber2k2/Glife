// Investimentos (protótipo "Glife — Investimentos"): patrimônio e ganho do mês, aportar e resgatar, rentabilidade
// comparada com o CDI, números principais, distribuição, ativos e vencimentos. Tudo sai do que está no aparelho; cotações,
// histórico e CDI se atualizam por trás, sem tirar nada da tela.
import {
  ASSET_KIND_LABELS,
  addDays,
  cdiReturns,
  dividendsSince,
  isAutoQuoted,
  periodReturns,
  portfolio,
  portfolioHeadline,
  portfolioReturns,
  quickCash,
  quoteSourceOf,
  upcomingMaturities,
  type AssetKind,
  type Period,
  type PortfolioQuestion,
  type PositionedAsset,
} from '@glife/domain/finance';
import { keyOf, type MarketItem } from '@glife/domain/quotes';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownToLine, ArrowUpFromLine, CalendarClock, ChartNoAxesColumn, MessageCircleQuestion, Plus, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';

import { AIInsight, BackHeader, Button, Card, Chip, IconButton, ListGroup, NavRow, Reveal, Screen, SectionHeader, SegmentedControl, Tag, Text, makeStyles, useTheme } from '@/shared/ui';

import { InvestLineChart } from '../components/charts/InvestLineChart';
import { dayMonth, signedPct } from '../components/charts/chartFormat';
import { dmy, todayIso } from '../components/format';
import { InsightSheet, RankingSheet, TargetsSheet } from '../components/investmentCards';
import { maturityText, pctSigned, quantityText, shareText } from '../components/investmentFormat';
import { ChartHeader, DistributionCard, HoldingRow, PickAssetSheet, StatPairs, type FlowAction } from '../components/investmentOverview';
import { ASSET_SORTS, PERIODS, PERIOD_TEXT, sortAssets, type AssetSort } from '../components/investmentPanel';
import { AssetRow, ClosedToggle, resultTone } from '../components/investmentRows';
import { InvestmentsEmpty } from '../components/investmentsEmpty';
import { MoneyEyeButton } from '../components/MoneyEyeButton';
import { useCountUp } from '../components/ui';
import { useInvestments, useRefreshQuotes } from '../hooks/useInvestments';
import { useMarketData, useTargets } from '../hooks/useMarket';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const openAsset = (id: string, action?: FlowAction) => router.push({ pathname: '/financas/investimento/[id]', params: action ? { id, action } : { id } });
const newAsset = (kind?: AssetKind) => router.push(kind ? { pathname: '/financas/investimento/novo', params: { kind } } : '/financas/investimento/novo');

/** Problema da cotação quando houver; senão tipo e o que identifica o ativo (taxa, quantidade ou instituição). */
function subOf({ asset, position }: PositionedAsset, notFound: ReadonlySet<string>): string {
  const source = quoteSourceOf(asset.kind);
  if (source && asset.quote_symbol && notFound.has(keyOf({ source, symbol: asset.quote_symbol }))) return 'código não encontrado';
  if (isAutoQuoted(asset.kind) && !position.hasPrice) return 'sem cotação';
  const units = position.units ? `${quantityText(position.units)} ${asset.kind === 'crypto' ? 'un.' : 'cotas'}` : '';
  // A taxa já diz que é renda fixa, e o ícone mostra o tipo: sozinha ela cabe inteira.
  return asset.rate_label ?? [ASSET_KIND_LABELS[asset.kind], units || asset.institution].filter(Boolean).join(' · ');
}

export function InvestmentsScreen() {
  const { money, signed, balance, toneOf, hidden } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const today = todayIso();
  const snap = useInvestments();
  const { notFound } = useRefreshQuotes(snap);
  const { book, cdi } = useMarketData(snap);
  const { save: saveTargets } = useTargets(snap?.targets ?? null);
  const [closedOpen, setClosedOpen] = useState(false);
  const [period, setPeriod] = useState<Period>('1A');
  const [sort, setSort] = useState<AssetSort>('value');
  const [flow, setFlow] = useState<FlowAction | null>(null);
  const [ranking, setRanking] = useState(false);
  const [insight, setInsight] = useState<{ q: PortfolioQuestion | null } | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  // `metas=1` (vindo do "Definir metas" do novo ativo): a folha de metas abre já aberta; fechar limpa o parâmetro.
  const { metas } = useLocalSearchParams<{ metas?: string }>();
  const askedTargets = metas === '1';
  const closeTargets = () => {
    setTargetsOpen(false);
    if (askedTargets) router.setParams({ metas: undefined });
  };

  const p = useMemo(() => (snap ? portfolio(snap.assets, snap.movements, today) : null), [snap, today]);
  // Conta dia a dia (pesada em carteiras antigas): a tela aparece primeiro, o gráfico entra logo em seguida.
  const input = useMemo(() => (p && snap ? { p, movements: snap.movements, book } : null), [p, snap, book]);
  const later = useDeferredValue(input, null);
  const returns = useMemo(() => (later ? portfolioReturns(later.p, later.movements, later.book, today) : null), [later, today]);
  const inPeriod = useMemo(() => periodReturns(returns?.total ?? [], period, today), [returns, period, today]);
  const cdiPct = useMemo(() => cdiReturns(cdi, inPeriod.dates), [cdi, inPeriod]);
  const total = useCountUp(p?.total ?? 0);
  const open = useMemo(() => (p ? sortAssets(p.groups.flatMap((g) => g.assets), sort) : []), [p, sort]);

  const header = <BackHeader title="Investimentos" subtitle="Finanças" fallback="/financas" right={<MoneyEyeButton />} />;
  if (!p || !snap) return <Screen>{header}</Screen>;

  const openMarket = (m: MarketItem) => {
    setRanking(false);
    const mine = snap.assets.find((a) => a.quote_symbol === m.symbol && quoteSourceOf(a.kind) === m.source);
    if (mine) openAsset(mine.id);
    else router.push({ pathname: '/financas/investimento/novo', params: { symbol: m.symbol, type: m.type, name: m.name, ...(m.priceE8 !== null ? { price: String(Math.round(m.priceE8 / 1e6)) } : {}) } });
  };

  if (snap.assets.length === 0)
    return (
      <Screen footer={<Button label="Adicionar primeiro ativo" icon={Plus} fullWidth onPress={() => newAsset()} />}>
        <BackHeader title="Investimentos" fallback="/financas" right={<IconButton icon={Plus} label="Novo ativo" onPress={() => newAsset()} />} />
        <Reveal>
          <InvestmentsEmpty onAdd={newAsset} onOpenMarket={openMarket} />
        </Reveal>
      </Screen>
    );

  const startFlow = (action: FlowAction) => (open.length === 1 && action === 'withdrawal' ? openAsset(open[0]!.asset.id, action) : setFlow(action));
  const month = periodReturns(returns?.total ?? [], '1M', today);
  const monthPct = month.pct.at(-1) ?? 0;
  const periodPct = inPeriod.pct.at(-1) ?? 0;
  // Carteira mais nova que o período: o número é desde o início.
  const periodText = inPeriod.dates[0] === returns?.total[0]?.date ? PERIOD_TEXT.Tudo : PERIOD_TEXT[period];
  const cdiEnd = cdiPct?.at(-1) ?? 0;
  const quick = quickCash(p);
  const maturities = upcomingMaturities(p, today);
  const largest = Math.max(1, ...open.map((x) => x.position.current));
  const headline = portfolioHeadline(p, snap.targets);

  return (
    <Screen>
      {header}
      <Reveal>
        <View style={s.top}>
          <View style={s.hero}>
            <Text variant="small" tone="tertiary">
              Patrimônio investido
            </Text>
            <Text variant="big" numeric numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Patrimônio investido ${money(p.total)}`}>
              {balance(total)}
            </Text>
            <View style={s.tagLine}>
              {returns && <Tag large icon={monthPct < 0 ? TrendingDown : TrendingUp} tone={hidden ? 'neutral' : monthPct < 0 ? 'danger' : 'success'} label={`${signed(month.gain)} · ${pctSigned(monthPct)}`} />}
              <Text variant="caption" tone="tertiary" numeric>
                {`no último mês · ${open.length} ${open.length === 1 ? 'ativo' : 'ativos'}`}
              </Text>
            </View>
          </View>
          <View style={s.actions}>
            <Button label="Aportar" icon={ArrowDownToLine} size="md" grow onPress={() => startFlow('contribution')} />
            <Button label="Resgatar" icon={ArrowUpFromLine} size="md" variant="secondary" grow disabled={open.length === 0} onPress={() => startFlow('withdrawal')} />
          </View>
        </View>

        <Card gap={t.space[3.5]} style={s.chartCard}>
          {inPeriod.pct.length > 1 ? (
            <InvestLineChart
              series={[
                { values: inPeriod.pct, color: t.colors.accent, area: true, label: 'Sua carteira' },
                ...(cdiPct ? [{ values: cdiPct, color: t.colors.textTertiary, dashed: true, label: 'CDI' }] : []),
              ]}
              dates={inPeriod.dates}
              formatTick={signedPct}
              header={(i) => {
                const value = i === null ? periodPct : inPeriod.pct[i]!;
                const badge = !cdiPct ? undefined : i !== null ? `CDI ${signedPct(cdiPct[i]!)}` : periodPct > 0 && cdiEnd > 0 ? `${Math.round((periodPct / cdiEnd) * 100)}% do CDI` : `CDI ${signedPct(cdiEnd)}`;
                return <ChartHeader caption={i === null ? `Rentabilidade ${periodText}` : `Sua carteira em ${dayMonth(inPeriod.dates[i]!)}`} value={signedPct(value)} tone={resultTone(value)} badge={badge} />;
              }}
              resetKey={period}
              accessibilityLabel={`Rentabilidade ${periodText}: ${signedPct(periodPct)}${cdiPct ? `; CDI ${signedPct(cdiEnd)}` : ''}`}
            />
          ) : (
            returns && (
              <Text variant="small" tone="tertiary">
                O gráfico de rentabilidade começa amanhã, com o segundo dia de carteira.
              </Text>
            )
          )}
          {inPeriod.pct.length > 1 && (
            <>
              <View style={s.legend}>
                <View style={s.legendItem}>
                  <View style={s.legendLine} />
                  <Text variant="micro" tone="secondary">
                    Sua carteira
                  </Text>
                </View>
                {cdiPct && (
                  <View style={s.legendItem}>
                    <View style={s.legendDash} />
                    <Text variant="micro" tone="secondary">
                      CDI
                    </Text>
                  </View>
                )}
              </View>
              <SegmentedControl label="Período" shape="pill" fullWidth options={PERIODS} value={period} onChange={setPeriod} />
            </>
          )}
        </Card>

        <StatPairs
          items={[
            { label: 'Valor aplicado', value: money(p.invested), sub: 'aportes menos resgates' },
            { label: 'Resultado', value: signed(p.result), sub: `${pctSigned(p.pct)} sobre o aplicado`, tone: toneOf(resultTone(p.result), 'primary') },
            { label: 'Proventos', value: money(dividendsSince(snap.assets, snap.movements, addDays(today, -365), today)), sub: 'últimos 12 meses' },
            { label: 'Resgate em até 1 dia', value: money(quick), sub: `${shareText(p.total > 0 ? quick / p.total : 0)} da carteira` },
          ]}
        />

        {headline && <AIInsight text={headline} actionLabel="Ver como equilibrar" onAction={() => setInsight({ q: 'concentracao' })} />}

        {open.length > 0 && (
          <View style={s.group}>
            <SectionHeader title="Distribuição" actionLabel={snap.targets ? 'Editar metas' : 'Definir metas'} onAction={() => setTargetsOpen(true)} />
            <DistributionCard portfolio={p} targets={snap.targets} />
          </View>
        )}

        <View style={s.group}>
          <SectionHeader title="Seus ativos" actionLabel="Adicionar" onAction={() => newAsset()} />
          {open.length > 2 && (
            <View style={s.sorts}>
              {ASSET_SORTS.map((o) => (
                <Chip key={o.value} label={o.label} size="sm" selected={sort === o.value} onPress={() => setSort(o.value)} />
              ))}
            </View>
          )}
          {open.length > 0 && (
            <ListGroup inset={t.size.rowInsetIcon}>
              {open.map((x) => {
                const change = periodReturns(returns?.byAsset.get(x.asset.id) ?? [], '1M', today).pct.at(-1) ?? 0;
                return (
                  <HoldingRow
                    key={x.asset.id}
                    item={x}
                    sub={subOf(x, notFound)}
                    share={p.total > 0 ? x.position.current / p.total : 0}
                    width={x.position.current / largest}
                    value={money(x.position.current)}
                    change={returns ? pctSigned(change) : ' '}
                    changeTone={toneOf(resultTone(change), 'tertiary')}
                    onPress={() => openAsset(x.asset.id)}
                  />
                );
              })}
            </ListGroup>
          )}
          {p.closed.length > 0 && <ClosedToggle count={p.closed.length} open={closedOpen} onPress={() => setClosedOpen((o) => !o)} />}
          {closedOpen && p.closed.length > 0 && (
            <ListGroup>
              {p.closed.map((x) => (
                <AssetRow
                  key={x.asset.id}
                  closed
                  name={x.asset.name}
                  sub={[x.asset.institution, x.position.lastDate ? `encerrado em ${dmy(x.position.lastDate)}` : ''].filter(Boolean).join(' · ')}
                  value={money(0)}
                  pct={signed(x.position.result)}
                  pctTone={toneOf(resultTone(x.position.result), 'tertiary')}
                  onPress={() => openAsset(x.asset.id)}
                />
              ))}
            </ListGroup>
          )}
        </View>

        {maturities.length > 0 && (
          <View style={s.group}>
            <SectionHeader title="Próximos vencimentos" />
            <ListGroup>
              {maturities.map((m) => (
                <NavRow key={m.asset.id} icon={CalendarClock} module="agenda" iconSize="md" label={m.asset.name} meta={`${dmy(m.date)} · ${maturityText(m.days)}`} onPress={() => openAsset(m.asset.id)} />
              ))}
            </ListGroup>
          </View>
        )}

        <View style={s.group}>
          <SectionHeader title="Explorar" />
          <ListGroup>
            <NavRow icon={ChartNoAxesColumn} module="investments" iconSize="md" label="Ranking" meta="Da sua carteira e do mercado" onPress={() => setRanking(true)} />
            <NavRow icon={MessageCircleQuestion} module="investments" iconSize="md" label="Leitura dos números" meta="Perguntas prontas sobre a carteira" onPress={() => setInsight({ q: null })} />
          </ListGroup>
        </View>
      </Reveal>

      <PickAssetSheet
        action={flow}
        assets={open}
        onClose={() => setFlow(null)}
        onPick={(id, action) => {
          setFlow(null);
          openAsset(id, action);
        }}
        onNew={() => {
          setFlow(null);
          newAsset();
        }}
      />
      <RankingSheet
        visible={ranking}
        onClose={() => setRanking(false)}
        portfolio={p}
        onOpenAsset={(id) => {
          setRanking(false);
          openAsset(id);
        }}
        onOpenMarket={openMarket}
      />
      <TargetsSheet visible={targetsOpen || askedTargets} targets={snap.targets} onClose={closeTargets} onSave={saveTargets} />
      <InsightSheet visible={insight !== null} initial={insight?.q ?? null} portfolio={p} targets={snap.targets} onClose={() => setInsight(null)} />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { gap: t.space[4] },
  hero: { gap: t.space[1.5] },
  tagLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space[2], minHeight: t.size.tagLarge },
  actions: { flexDirection: 'row', gap: t.space[3] },
  chartCard: { minHeight: t.size.investChartCard },
  legend: { flexDirection: 'row', gap: t.space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  legendLine: { width: t.space[3.5], height: t.size.chartStroke, borderRadius: t.size.chartStroke, backgroundColor: t.colors.accent },
  legendDash: { width: t.space[3.5], height: 0, borderTopWidth: t.size.chartStroke, borderStyle: 'dashed', borderColor: t.colors.textTertiary },
  group: { gap: t.space[3] },
  sorts: { flexDirection: 'row', gap: t.space[1.5] },
}));
