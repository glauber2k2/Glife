// Investimentos (protótipo "Glife — Investimentos"): patrimônio e ganho do mês, aportar e resgatar, rentabilidade
// comparada com o CDI, números principais, Glife IA, distribuição, ativos e próximos eventos. Tudo sai do que está no
// aparelho; cotações, histórico e CDI se atualizam por trás, sem tirar nada da tela. Ranking, metas e as outras
// perguntas ficam na folha que o cartão da Glife IA abre.
import {
  accountBalance,
  addDays,
  cdiReturns,
  dividendsSince,
  emergencyReserve,
  expectedDividend,
  isAutoQuoted,
  monthOf,
  periodReturns,
  portfolio,
  portfolioHeadline,
  portfolioReturns,
  quickCash,
  quoteSourceOf,
  reserveHeadline,
  upcomingMaturities,
  type AssetKind,
  type Period,
  type PortfolioQuestion,
  type PositionedAsset,
} from '@glife/domain/finance';
import { keyOf, type MarketItem } from '@glife/domain/quotes';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowDownToLine, ArrowUpFromLine, CalendarClock, ChartNoAxesColumn, Coins, Plus, Target, TrendingDown, TrendingUp } from 'lucide-react-native';
import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';

import { AIInsight, BackHeader, Button, Card, ListGroup, NavRow, Reveal, Screen, SectionHeader, SegmentedControl, Tag, Text, assetHue, makeStyles, moduleHue, useTheme, Block, Columns, useFrame } from '@/shared/ui';

import { KIND_ICONS } from '../components/assetKindIcons';
import { InvestLineChart } from '../components/charts/InvestLineChart';
import { signedPct, tickPct } from '../components/charts/chartFormat';
import { MONTH_NAMES, dm, dmy, todayIso } from '../components/format';
import { InsightSheet, RankingSheet, TargetsSheet } from '../components/investmentCards';
import { KIND_NAMES, assetSubName, assetTitle, maturityText, ofName, pctSigned, shareText, unitsText } from '../components/investmentFormat';
import { EventRow, HoldingRow, InvestList } from '../components/investmentList';
import { ChartHeader, DistributionCard, Grown, PickAssetSheet, StatPairs, type FlowAction } from '../components/investmentOverview';
import { PERIODS, PERIOD_POINTS, periodText, sortAssets } from '../components/investmentPanel';
import { AssetRow, ClosedToggle, resultTone } from '../components/investmentRows';
import { InvestmentsEmpty } from '../components/investmentsEmpty';
import { MoneyEyeButton } from '../components/MoneyEyeButton';
import { useChartsSource } from '../hooks/useCharts';
import { useInvestments, useRefreshQuotes } from '../hooks/useInvestments';
import { useMarketData, useTargets } from '../hooks/useMarket';
import { useMoneyFormat } from '../hooks/useMoneyFormat';

const openAsset = (id: string, action?: FlowAction) => router.push({ pathname: '/financas/investimento/[id]', params: action ? { id, action } : { id } });
const newAsset = (kind?: AssetKind) => router.push(kind ? { pathname: '/financas/investimento/novo', params: { kind } } : '/financas/investimento/novo');

/** Problema da cotação quando houver; senão tipo e o que identifica o ativo (taxa, quantidade ou instituição). */
export function subOf({ asset, position }: PositionedAsset, notFound: ReadonlySet<string>): string {
  return withName(asset, subDetail({ asset, position }, notFound));
}

/** Com o código no título, o nome abre o subtítulo ("Petrobras PN · 100 cotas"). */
const withName = (asset: PositionedAsset['asset'], parts: string[]) => [assetSubName(asset) ?? '', ...parts].filter(Boolean).join(' · ');

function subDetail({ asset, position }: PositionedAsset, notFound: ReadonlySet<string>): string[] {
  const source = quoteSourceOf(asset.kind);
  if (source && asset.quote_symbol && notFound.has(keyOf({ source, symbol: asset.quote_symbol }))) return ['código não encontrado'];
  if (isAutoQuoted(asset.kind) && !position.hasPrice) return ['sem cotação'];
  return [KIND_NAMES[asset.kind], asset.rate_label ?? (position.units ? unitsText(position.units, asset) : asset.institution ?? '')];
}

interface UpcomingEvent {
  key: string;
  date: string;
  /** null: vencimento (abre o ativo, sem valor) */
  amount: number | null;
  title: string;
  sub: string;
  assetId: string;
}

/** "dezembro e janeiro": meses dos eventos deste mês e do próximo. */
function eventMonths(events: readonly UpcomingEvent[], today: string): string | undefined {
  const near = [...new Set(events.filter((e) => e.date <= addDays(today, 62)).map((e) => monthOf(e.date)))].slice(0, 2);
  return near.map((m) => MONTH_NAMES[Number(m.slice(5, 7)) - 1]).join(' e ') || undefined;
}

export function InvestmentsScreen() {
  const { money, signed, balance, toneOf, hidden } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const { wide } = useFrame();
  const today = todayIso();
  const snap = useInvestments();
  const { notFound } = useRefreshQuotes(snap);
  const { book, cdi } = useMarketData(snap);
  const { save: saveTargets } = useTargets(snap?.targets ?? null);
  const [closedOpen, setClosedOpen] = useState(false);
  const [period, setPeriod] = useState<Period>('1A');
  const [flow, setFlow] = useState<FlowAction | null>(null);
  const [ranking, setRanking] = useState(false);
  const [insight, setInsight] = useState<PortfolioQuestion | null>(null);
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
  const ledger = useChartsSource();
  const reserve = useMemo(() => {
    if (!p || !ledger) return null;
    const { accounts, transactions, flows } = ledger.data;
    const boxes = accounts.filter((a) => a.deleted_at === null && a.is_reserve).reduce((sum, a) => sum + accountBalance(a, transactions, flows), 0);
    return emergencyReserve(p, boxes, ledger.entries, today);
  }, [p, ledger, today]);
  const open = useMemo(() => (p ? sortAssets(p.groups.flatMap((g) => g.assets)) : []), [p]);

  const header = <BackHeader title="Investimentos" subtitle="Finanças" fallback="/financas" right={<MoneyEyeButton />} />;
  if (!p || !snap)
    return <Screen header={header}>{null}</Screen>;

  const openMarket = (m: MarketItem) => {
    setRanking(false);
    const mine = snap.assets.find((a) => a.quote_symbol === m.symbol && quoteSourceOf(a.kind) === m.source);
    if (mine) openAsset(mine.id);
    else router.push({ pathname: '/financas/investimento/novo', params: { symbol: m.symbol, type: m.type, name: m.name, ...(m.priceE8 !== null ? { price: String(Math.round(m.priceE8 / 1e6)) } : {}) } });
  };

  if (snap.assets.length === 0)
    return (
      <Screen header={<BackHeader title="Investimentos" subtitle="Finanças" fallback="/financas" />} footer={<Button label="Adicionar primeiro ativo" icon={Plus} fullWidth onPress={() => newAsset()} />}>
        <Reveal>
          <InvestmentsEmpty onAdd={newAsset} onOpenMarket={openMarket} />
        </Reveal>
      </Screen>
    );

  const startFlow = (action: FlowAction) => (open.length === 1 && action === 'withdrawal' ? openAsset(open[0]!.asset.id, action) : setFlow(action));
  const month = periodReturns(returns?.total ?? [], '1M', today);
  const monthPct = month.pct.at(-1) ?? 0;
  const periodPct = inPeriod.pct.at(-1) ?? 0;
  const span = periodText(period, inPeriod.dates, inPeriod.dates[0] === returns?.total[0]?.date);
  const cdiEnd = cdiPct?.at(-1) ?? 0;
  const quick = quickCash(p);
  const paid = dividendsSince(snap.assets, snap.movements, addDays(today, -365), today);
  const largest = Math.max(1, ...open.map((x) => x.position.current));

  const events: UpcomingEvent[] = [
    ...open.flatMap(({ asset }) => {
      const d = expectedDividend(asset, snap.movements, today);
      return d ? [{ key: `d-${asset.id}`, date: d.date, amount: d.amount, title: `Provento ${ofName(assetTitle(asset))}`, sub: `${dm(d.date)} · estimado, ${unitsText(d.units, asset)}`, assetId: asset.id }] : [];
    }),
    ...upcomingMaturities(p, today).map((m) => ({ key: `v-${m.asset.id}`, date: m.date, amount: null, title: `Vencimento ${ofName(assetTitle(m.asset))}`, sub: `${dmy(m.date)} · ${maturityText(m.days)}`, assetId: m.asset.id })),
  ].sort((a, b) => (a.date < b.date ? -1 : 1));

  const distribution = open.length > 0 && (
          <Block>
            <SectionHeader title="Distribuição" />
            <DistributionCard portfolio={p} />
          </Block>
        );

  const concentrated = portfolioHeadline(p, snap.targets);
  const insightCard: { text: string; action: string; q: PortfolioQuestion } = reserve
    ? { text: reserveHeadline(reserve, money), action: 'Ver plano da reserva', q: 'reserva' }
    : concentrated
      ? { text: concentrated, action: 'Ver como equilibrar', q: 'concentracao' }
      : { text: `Você aplicou ${money(p.invested)} e o resultado é ${signed(p.result)}. Quer ver o que mais rendeu?`, action: 'Ver análise', q: 'melhor' };

  return (
    <Screen header={header} footer={wide ? <Button label="Novo ativo" icon={Plus} onPress={() => newAsset()} /> : undefined}>
      <Columns
 side={<Reveal>
{!wide && distribution}
        <Block>
          <SectionHeader title="Seus ativos" actionLabel={wide ? 'Todos' : 'Adicionar'} onAction={() => (wide ? router.push('/financas/ativos') : newAsset())} />
          {open.length > 0 && (
            <InvestList>
              {open.map((x) => {
                const change = periodReturns(returns?.byAsset.get(x.asset.id) ?? [], '1M', today).pct.at(-1) ?? 0;
                return (
<HoldingRow
                        key={x.asset.id}
                        icon={KIND_ICONS[x.asset.kind]}
                        hue={assetHue[x.asset.kind]}
                        name={assetTitle(x.asset)}
                        sub={subOf(x, notFound)}
                        share={p.total > 0 ? x.position.current / p.total : 0}
                        width={x.position.current / largest}
                        value={<Grown value={x.position.current}>{(k) => money(Math.round(x.position.current * k))}</Grown>}
                        valueLabel={money(x.position.current)}
                        change={returns ? pctSigned(change) : ' '}
                        changeTone={toneOf(resultTone(change), 'tertiary')}
                        onPress={() => openAsset(x.asset.id)}
                      />
                );
              })}
            </InvestList>
          )}
          {p.closed.length > 0 && <ClosedToggle count={p.closed.length} open={closedOpen} onPress={() => setClosedOpen((o) => !o)} />}
          {closedOpen && p.closed.length > 0 && (
            <ListGroup>
              {p.closed.map((x) => (
                <AssetRow
                  key={x.asset.id}
                  closed
                  name={assetTitle(x.asset)}
                  sub={withName(x.asset, [x.asset.institution ?? '', x.position.lastDate ? `encerrado em ${dmy(x.position.lastDate)}` : ''])}
                  value={money(0)}
                  pct={signed(x.position.result)}
                  pctTone={toneOf(resultTone(x.position.result), 'tertiary')}
                  onPress={() => openAsset(x.asset.id)}
                />
              ))}
            </ListGroup>
          )}
        </Block>

        {wide && distribution}
        <Block>
          <SectionHeader title="Próximos eventos" meta={eventMonths(events, today)} />
          {events.length > 0 ? (
            <InvestList>
              {events.map((e) => (
                <EventRow
                  key={e.key}
                  icon={e.amount === null ? CalendarClock : Coins}
                  hue={moduleHue.agenda}
                  title={e.title}
                  sub={e.sub}
                  value={e.amount === null ? undefined : signed(e.amount)}
                  valueTone={toneOf('success', 'primary')}
                  onPress={() => openAsset(e.assetId)}
                />
              ))}
            </InvestList>
          ) : (
            <Card padding="sm">
              <Text variant="small" tone="tertiary">
                Vencimentos e proventos esperados aparecem aqui.
              </Text>
            </Card>
          )}
        </Block>
      </Reveal>}
>
<Reveal>

        <View style={s.top}>
          <View style={s.hero}>
            <Text variant="small" tone="tertiary">
              Patrimônio investido
            </Text>
            <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Patrimônio investido ${money(p.total)}`}>
              <Grown value={p.total}>{(k) => balance(Math.round(p.total * k))}</Grown>
            </Text>
            <View style={s.tagLine}>
              {returns && <Tag large icon={monthPct < 0 ? TrendingDown : TrendingUp} tone={hidden ? 'neutral' : monthPct < 0 ? 'danger' : 'success'} label={`${signed(month.gain)} · ${pctSigned(monthPct).slice(1)}`} />}
              <Text variant="caption" tone="tertiary" numeric>
                {`no mês · ${open.length} ${open.length === 1 ? 'ativo' : 'ativos'}`}
              </Text>
            </View>
          </View>
          <View style={s.actions}>
            <Button label="Aportar" icon={ArrowDownToLine} size="compact" variant={wide ? 'neutral' : 'primary'} flat grow onPress={() => startFlow('contribution')} />
            <Button label="Resgatar" icon={ArrowUpFromLine} size="compact" variant={wide ? 'neutral' : 'secondary'} grow disabled={open.length === 0} onPress={() => startFlow('withdrawal')} />
          </View>
        </View>

        <Block fill>
<Card padding="none" gap={t.space[3.5]} style={s.chartCard}>
          {inPeriod.pct.length > 1 ? (
            <InvestLineChart
              series={[{ values: inPeriod.pct, label: 'Sua carteira' }, ...(cdiPct ? [{ values: cdiPct, label: 'CDI' }] : [])]}
              dates={inPeriod.dates}
              points={PERIOD_POINTS[period]}
              formatTick={tickPct}
              header={(at) => {
                const value = at ? inPeriod.pct[at.index]! : periodPct;
                const badge = !cdiPct ? undefined : at ? `CDI ${signedPct(cdiPct[at.index]!)}` : periodPct > 0 && cdiEnd > 0 ? `${Math.round((periodPct / cdiEnd) * 100)}% do CDI` : `CDI ${signedPct(cdiEnd)}`;
                return <ChartHeader caption={at ? `Sua carteira em ${at.day}` : `Rentabilidade ${span}`} value={signedPct(value)} tone={resultTone(value)} badge={badge} />;
              }}
              resetKey={period}
              accessibilityLabel={`Rentabilidade ${span}: ${signedPct(periodPct)}${cdiPct ? `; CDI ${signedPct(cdiEnd)}` : ''}`}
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
              <SegmentedControl label="Período" shape="block" compact options={PERIODS} value={period} onChange={setPeriod} />
            </>
          )}
        </Card>
</Block>

        <Grown value={p.total}>
          {(k) => (
            <StatPairs
              items={[
                { label: 'Valor aplicado', value: money(Math.round(p.invested * k)), sub: 'soma dos aportes' },
                { label: 'Resultado', value: signed(Math.round(p.result * k)), sub: `${signedPct(p.pct)} sobre o aplicado`, tone: toneOf(resultTone(p.result), 'primary') },
                { label: 'Proventos', value: money(Math.round(paid * k)), sub: 'últimos 12 meses' },
                { label: 'Resgate em até 1 dia', value: money(Math.round(quick * k)), sub: `${shareText(p.total > 0 ? quick / p.total : 0)} da carteira` },
              ]}
            />
          )}
        </Grown>

        <AIInsight label="Glife IA" text={insightCard.text} actionLabel={insightCard.action} onAction={() => setInsight(insightCard.q)} />

</Reveal>
</Columns>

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
      <InsightSheet visible={insight !== null} initial={insight ?? insightCard.q} portfolio={p} targets={snap.targets} reserve={reserve} onClose={() => setInsight(null)}>
        <ListGroup>
          <NavRow
            icon={Target}
            module="investments"
            iconSize="md"
            label={snap.targets ? 'Editar metas' : 'Definir metas'}
            onPress={() => {
              setInsight(null);
              setTargetsOpen(true);
            }}
          />
          <NavRow
            icon={ChartNoAxesColumn}
            module="investments"
            iconSize="md"
            label="Ranking"
            onPress={() => {
              setInsight(null);
              setRanking(true);
            }}
          />
        </ListGroup>
      </InsightSheet>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  top: { gap: t.space[4] },
  hero: { gap: t.space[1.5] },
  tagLine: { marginTop: t.space[0.5], flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: t.space[2], minHeight: t.size.tagLarge },
  actions: { flexDirection: 'row', gap: t.space[3] },
  chartCard: { flexGrow: 1, minHeight: t.size.investChartCard, paddingTop: t.space[4.5], paddingHorizontal: t.space[4], paddingBottom: t.space[4] },
  legend: { flexDirection: 'row', gap: t.space[4] },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[1.5] },
  legendLine: { width: t.space[3.5], height: t.size.barEmpty, borderRadius: t.size.chartStroke, backgroundColor: t.colors.accent },
  legendDash: { width: t.space[3.5], height: 0, borderTopWidth: t.size.chartStroke, borderStyle: 'dashed', borderColor: t.colors.textQuaternary },
}));
