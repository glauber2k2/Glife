// Investimentos, detalhe do ativo (protótipo "Glife — Investimentos"): saldo, gráfico, posição, de onde vem o retorno,
// Glife IA, proventos, ficha, movimentos e notas, com Aportar e Resgatar presos no rodapé. O menu ⋯ guarda o resto
// (leitura dos números, estatísticas, rendimento, provento, novo valor, notas, editar, encerrar, excluir). Tudo com
// desfazer. A cotação vencida é pedida por trás.
import {
  accountBalance,
  addDays,
  assetInsight,
  assetPosition,
  assetReturns,
  assetStats,
  dividendMonths,
  dividendsSince,
  expectedDividend,
  fixedIncomeFacts,
  isAutoQuoted,
  isPaidDividend,
  liquidityOf,
  periodReturns,
  portfolio,
  quoteSourceOf,
  type InvestmentMovement,
  type Liquidity,
  type MovementKind,
  type Period,
} from "@glife/domain/finance";
import { keyOf } from "@glife/domain/quotes";
import { router, useLocalSearchParams } from "expo-router";
import { Archive, ArrowDownToLine, ArrowUpFromLine, ChartNoAxesColumn, Coins, Ellipsis, Link2, MessageCircleQuestion, Pencil, Plus, Radio, RefreshCw, StickyNote, Trash2, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, View } from "react-native";

import {
  AIInsight,
  BackHeader,
  Button,
  Card,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  Reveal,
  Screen,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Tag,
  Text,
  assetHue,
  makeStyles,
  moduleColors,
  moduleHue,
  useTheme,
  useToast,
  Block,
  Columns,
  useFrame,
} from "@/shared/ui";

import { LinkedNotesField, useLinkedNotes, useOpenTarget } from '@/features/links';

import { MovementSheet, type MovementDraft } from "../components/MovementSheet";
import { AboutCard, DividendCard, PositionCard, RefreshLink, ReturnSources, type PositionItem } from "../components/assetBlocks";
import { assetChartData, assetHeadline } from "../components/assetDetail";
import { KIND_ICONS } from "../components/assetKindIcons";
import { AssetInsightPanel, AssetStatsGrid, useApplyLinkedNow } from "../components/assetPanels";
import { InvestLineChart } from "../components/charts/InvestLineChart";
import { signedPct, tickMoney } from "../components/charts/chartFormat";
import { MONEY_MASK, dm, dmy, todayIso } from "../components/format";
import { KIND_NAMES, assetSubName, assetTitle, dayTime, maturityText, ofName, pctSigned, shareText, unitsText } from "../components/investmentFormat";
import { EventRow, InvestList } from "../components/investmentList";
import { ChartHeader, Grown } from "../components/investmentOverview";
import { PERIODS, PERIOD_POINTS, periodText } from "../components/investmentPanel";
import { resultTone } from "../components/investmentRows";
import { ActionRow } from "../components/shoppingSheets";
import { useMoneyFormat } from "../hooks/useMoneyFormat";
import { useFinance } from "../hooks/FinanceData";
import { useInvestments, useRefreshQuotes } from "../hooks/useInvestments";
import { useMarketData } from "../hooks/useMarket";
import { useDetailBack, useDetailId } from '@/shared/navigation/Split';

const SOURCE_LABELS = { brapi: "B3", coingecko: "CoinGecko" } as const;
const SAVED: Record<MovementKind, string> = {
  contribution: "Aporte registrado",
  withdrawal: "Resgate registrado",
  income: "Rendimento registrado",
  quote: "Cotação atualizada",
};
const DELETED: Record<MovementKind, string> = {
  contribution: "Aporte excluído",
  withdrawal: "Resgate excluído",
  income: "Rendimento excluído",
  quote: "Cotação excluída",
};
/** Movimentos visíveis antes de "Ver todos". */
const RECENT = 3;
const MOVE_ICONS: Record<MovementKind, LucideIcon> = { contribution: ArrowDownToLine, withdrawal: ArrowUpFromLine, income: Coins, quote: Pencil };
const LIQUIDITY_SHORT: Record<Liquidity, string> = { same_day: "Diária", d1: "D+1, em dias úteis", d2: "D+2, em dias úteis", d30: "Até 30 dias", maturity: "No vencimento" };
const OSCILLATION = { low: "Baixa", medium: "Média", high: "Alta · varia mais que o resto" } as const;
const warn = (what: string) => (e: unknown) => console.warn(what, e);

export function InvestmentAssetScreen() {
  const { money, signed, balance, toneOf, hidden } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const today = todayIso();
  const id = useDetailId();
  const back = useDetailBack('/financas/investimentos');
  const { wide } = useFrame();
  const { movementId, action } = useLocalSearchParams<{ movementId?: string; action?: string }>();
  const { repos, data } = useFinance();
  const snap = useInvestments();
  const { refreshing, refresh, notFound } = useRefreshQuotes(snap);
  const [menu, setMenu] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [localSheet, setSheet] = useState<{
    kind: MovementKind | "dividend";
    editing: InvestmentMovement | null;
  } | null>(null);

  const asset = snap?.assets.find((a) => a.id === id) ?? null;
  const movements = useMemo(
    () =>
      snap && asset
        ? snap.movements.filter((m) => m.asset_id === asset.id)
        : [],
    [snap, asset],
  );
  const pos = asset ? assetPosition(asset, movements, today) : null;
  const [panel, setPanel] = useState<"stats" | "reading" | "links" | null>(null);
  /** cotação atualizada pelo botão: a linha se desenha de novo */
  const [redraw, setRedraw] = useState(0);
  const [allMoves, setAllMoves] = useState(false);
  const [period, setPeriod] = useState<Period>("1A");
  const { book } = useMarketData(snap);
  const prices = asset ? (book.get(asset.id) ?? []) : [];
  const linked = useLinkedNotes("asset", id);
  useApplyLinkedNow(linked, id);
  const openTarget = useOpenTarget();
  const p = snap ? portfolio(snap.assets, snap.movements, today) : null;
  const accounts = useMemo(
    () =>
      (data?.accounts ?? [])
        .filter(
          (a) =>
            a.deleted_at === null && !a.archived && a.kind !== "credit_card",
        )
        .map((account) => ({
          account,
          balance: accountBalance(account, data!.transactions, data!.flows),
        })),
    [data],
  );
  const accountName = (accountId: string | null) =>
    data?.accounts.find((a) => a.id === accountId)?.name;
  const requestedMovement = movementId ? movements.find((m) => m.id === movementId) : undefined;
  const sheet = localSheet ?? (
    requestedMovement
      ? { kind: requestedMovement.kind, editing: requestedMovement }
      : action === "dividend" || action === "contribution" || action === "withdrawal"
        ? { kind: action, editing: null }
        : null
  );
  const closeSheet = () => {
    setSheet(null);
    if (movementId || action) router.setParams({ movementId: undefined, action: undefined });
  };

  useEffect(() => {
    if (asset && movementId && !requestedMovement) {
      toast({ message: "Movimento não encontrado no histórico." });
      router.setParams({ movementId: undefined });
    }
  }, [asset, movementId, requestedMovement, toast]);

  if (!snap) return <Screen>{null}</Screen>;
  if (!asset || !pos) {
    return (
      <Screen header={<BackHeader title="Investimento" fallback="/financas/investimentos" />}>
        <EmptyState
          title="Ativo não encontrado"
          mood="pensando"
          message="Este ativo não existe mais."
          actionLabel="Ver investimentos"
          onAction={() => router.replace("/financas/investimentos")}
        />
      </Screen>
    );
  }

  const auto = isAutoQuoted(asset.kind);
  const source = quoteSourceOf(asset.kind);
  const title = assetTitle(asset);
  const eyebrow = [
    asset.kind === "crypto" ? "Criptomoeda" : KIND_NAMES[asset.kind],
    assetSubName(asset) ?? "",
    source === "brapi" ? "B3" : asset.institution,
    pos.closed ? "Encerrado" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const missing =
    !!source &&
    !!asset.quote_symbol &&
    notFound.has(keyOf({ source, symbol: asset.quote_symbol }));
  const quoteLine = missing
    ? `Código ${asset.quote_symbol} não encontrado na ${SOURCE_LABELS[source!]}. Confira em Editar.`
    : auto
      ? asset.last_price_at
        ? `Cotação de ${dayTime(asset.last_price_at)} · ${SOURCE_LABELS[source!]}`
        : "Aguardando a primeira cotação"
      : pos.lastDate
        ? `Valor informado por você em ${dm(pos.lastQuoteDate ?? pos.lastDate)}`
        : "Sem valor informado";
  const unitPrice =
    asset.last_price_e8 !== null ? Math.round(asset.last_price_e8 / 1e6) : null;
  const stats = assetStats(asset, pos, movements, prices, today);
  const chart = assetChartData(asset, movements, prices, today, period);
  const avgCents =
    auto && pos.units && pos.units > 0 && pos.invested > 0
      ? Math.round(pos.invested / (pos.units / 1e8))
      : null;

  /** Fechada, a lista mostra só dinheiro que entrou ou saiu; os valores informados ficam em "Ver todos". */
  const history = allMoves ? [...movements].reverse() : movements.filter((m) => m.kind !== "quote").reverse().slice(0, RECENT);
  const unitsAt = (date: string) => assetPosition(asset, movements.filter((m) => m.date <= date), date).units ?? 0;
  /** "R$ 1,10 por cota" do provento, com as cotas daquele dia */
  const perUnit = (m: InvestmentMovement) => {
    const units = auto && asset.kind !== "crypto" ? unitsAt(m.date) : 0;
    return units > 0 ? `${money(Math.round(m.amount_cents / (units / 1e8)))} por cota` : "";
  };
  const firstDeposit = movements.find((m) => m.kind === "contribution")?.id;
  const moveRow = (m: InvestmentMovement) => {
    const account = accountName(m.account_id);
    const qty = m.quantity !== null ? unitsText(m.quantity, asset) : "";
    switch (m.kind) {
      case "contribution":
        return { title: [!auto && m.id === firstDeposit ? "Aplicação inicial" : "Aporte", qty].filter(Boolean).join(" · "), sub: account ? `saiu ${ofName(account)}` : m.notes, value: money(m.amount_cents) };
      case "withdrawal":
        return { title: ["Resgate", qty].filter(Boolean).join(" · "), sub: account ? `foi para ${account}` : m.notes, value: signed(m.amount_cents), tone: "success" as const };
      case "income":
        return { title: auto || isPaidDividend(m) ? "Provento" : "Rendimento", sub: perUnit(m) || m.notes, value: signed(m.amount_cents), tone: resultTone(m.amount_cents) };
      case "quote":
        return { title: "Valor informado", sub: m.notes, value: money(m.amount_cents) };
    }
  };

  const returns = assetReturns(asset, movements, prices, today);
  const month = periodReturns(returns, "1M", today);
  const monthPct = month.pct.at(-1) ?? 0;
  const inPeriod = periodReturns(returns, period, today);
  /** Variação até o índice: preço nos automáticos; nos manuais, rentabilidade (aporte não conta como alta). */
  const changeAt = (i: number) => (chart.kind === "price" ? (chart.values[0] ? chart.values[i]! / chart.values[0] - 1 : 0) : (inPeriod.pct[i] ?? 0));
  const span = periodText(period, chart.dates, chart.kind !== "price" && chart.dates[0] === returns[0]?.date);
  const shares = asset.kind === "stocks" || asset.kind === "reits";
  const resultColor = toneOf(resultTone(pos.result), "primary");
  const growth = pos.result - (auto ? pos.income : 0);
  const paid12 = dividendsSince([asset], movements, addDays(today, -365), today);
  const edit = () => router.push({ pathname: "/financas/investimento/editar/[id]", params: { id: asset.id } });
  /** Sem a informação, o espaço vira o atalho para preencher. */
  const orInform = (label: string, value: string | null): PositionItem => (value ? { label, value } : { label, value: "Informar", tone: "accent", onPress: edit });
  const liquidity = liquidityOf(asset);
  const inMonth: PositionItem = { label: "No mês", value: pctSigned(monthPct), tone: toneOf(resultTone(monthPct), "primary") };
  const position: PositionItem[] = auto
    ? [
        { label: shares ? "Cotas" : "Quantidade", value: shares ? unitsText(Math.max(pos.units ?? 0, 0), asset).replace(/ cotas?$/, "") : unitsText(Math.max(pos.units ?? 0, 0), asset) },
        { label: "Preço médio", value: avgCents === null ? "—" : money(avgCents) },
        { label: "Preço atual", value: unitPrice === null ? "—" : unitPrice > 0 ? money(unitPrice) : "< R$ 0,01" },
        { label: "Investido", value: money(pos.invested) },
        { label: "Valorização", value: signed(growth), tone: toneOf(resultTone(growth), "primary") },
        shares ? { label: "Proventos (12 meses)", value: paid12 > 0 ? signed(paid12) : money(0), tone: toneOf(resultTone(paid12), "primary") } : inMonth,
      ]
    : [
        { label: "Aplicado", value: money(pos.invested) },
        { label: "Rendimento", value: signed(pos.result), tone: resultColor },
        orInform("Taxa", asset.rate_label),
        orInform("Vencimento", asset.maturity_date && dmy(asset.maturity_date)),
        orInform("Liquidez", liquidity && LIQUIDITY_SHORT[liquidity]),
        inMonth,
      ];

  // Mês atual ainda sem provento: a janela termina no mês passado, para a última barra ser um pagamento.
  const thisYear = dividendMonths(asset, movements, today);
  const dividends = thisYear.at(-1)!.total === 0 ? dividendMonths(asset, movements, addDays(`${today.slice(0, 8)}01`, -1)) : thisYear;
  const lastPaid = [...movements].reverse().find((m) => m.kind === "income" && (auto || isPaidDividend(m))) ?? null;
  const next = expectedDividend(asset, movements, today);
  const daysLeft = asset.maturity_date ? Math.round((Date.parse(asset.maturity_date) - Date.parse(today)) / 86_400_000) : 0;
  const headline = assetHeadline({
    name: title,
    kind: asset.kind,
    rate: asset.rate_label,
    maturity: asset.maturity_date,
    liquidity,
    dividends: paid12,
    invested: pos.invested,
    next: next?.date ?? null,
    monthPct,
    share: p && p.total > 0 ? pos.current / p.total : 0,
    today,
    money,
  });
  const facts = fixedIncomeFacts(asset, movements, today);
  const about = [
    { label: "Tipo", value: facts.type ?? (asset.kind === "crypto" ? "Criptomoeda" : KIND_NAMES[asset.kind]) },
    ...(auto ? [{ label: "Liquidez", value: asset.kind === "crypto" ? "Imediata, 24 horas" : liquidity ? LIQUIDITY_SHORT[liquidity] : "" }] : []),
    { label: "Emissor", value: asset.kind === "fixed_income" ? asset.institution : asset.kind === "treasury" ? (facts.guarantee ?? "") : "" },
    { label: "Onde está", value: asset.kind === "fixed_income" ? "" : asset.institution },
    { label: "Garantia", value: asset.kind === "fixed_income" ? (facts.guarantee ?? "") : "" },
    { label: "Imposto de renda", value: facts.tax ?? "" },
    { label: "Próximo provento", value: next ? `${dm(next.date)} · estimado ${money(next.amount)}` : "" },
    { label: "Oscilação", value: auto && !next && stats.oscillation ? OSCILLATION[stats.oscillation] : "" },
    { label: "Aplicado desde", value: !auto && !facts.tax && pos.firstDate ? dmy(pos.firstDate) : "" },
    { label: "Prazo", value: asset.maturity_date && !facts.tax ? maturityText(daysLeft) : "" },
    { label: "Observação", value: asset.notes },
  ].filter((row) => row.value);
  const iconColors = moduleColors(assetHue[asset.kind], t.scheme);
  const openSheet = (kind: MovementKind | "dividend") => {
    setMenu(false);
    setSheet({ kind, editing: null });
  };

  const saveMovement = async (draft: MovementDraft) => {
    const editing = sheet?.editing ?? null;
    try {
      if (editing) {
        const before = {
          kind: editing.kind,
          amount_cents: editing.amount_cents,
          quantity: editing.quantity,
          date: editing.date,
          account_id: editing.account_id,
          notes: editing.notes,
        };
        await repos.investments.updateMovement(editing.id, draft);
        closeSheet();
        toast({
          message: "Movimento atualizado",
          actionLabel: "Desfazer",
          onAction: () =>
            void repos.investments
              .updateMovement(editing.id, before)
              .catch(warn("Falha ao desfazer")),
        });
      } else {
        const m = await repos.investments.addMovement({
          ...draft,
          asset_id: asset.id,
        });
        closeSheet();
        toast({
          message: isPaidDividend(m) ? "Dividendo registrado" : SAVED[m.kind],
          actionLabel: "Desfazer",
          onAction: () =>
            void repos.investments
              .removeMovement(m.id)
              .catch(warn("Falha ao desfazer")),
        });
      }
    } catch (e) {
      warn("Falha ao salvar o movimento")(e);
      toast({
        message: isPaidDividend(draft)
          ? "Confira se o dividendo tem valor positivo e se a conta de recebimento está disponível."
          : "Não foi possível salvar: confira o valor, a quantidade (até 8 casas) e se o resgate não passa das cotas.",
      });
    }
  };

  const deleteMovement = async (m: InvestmentMovement) => {
    closeSheet();
    try {
      await repos.investments.removeMovement(m.id);
      toast({
        message: isPaidDividend(m) ? "Dividendo excluído" : DELETED[m.kind],
        actionLabel: "Desfazer",
        onAction: () =>
          void repos.investments
            .restoreMovement(m.id)
            .catch(warn("Falha ao desfazer")),
      });
    } catch (e) {
      warn("Falha ao excluir o movimento")(e);
      toast({
        message:
          auto && m.kind === "contribution"
            ? "Não foi possível excluir: sem este aporte, as cotas ficariam negativas. Exclua o resgate antes."
            : "Não foi possível excluir o movimento.",
      });
    }
  };

  const close = async () => {
    setMenu(false);
    try {
      const m = await repos.investments.close(asset.id, today);
      toast({
        message: "Ativo encerrado",
        actionLabel: "Desfazer",
        onAction: () =>
          void repos.investments
            .removeMovement(m.id)
            .catch(warn("Falha ao desfazer")),
      });
    } catch (e) {
      warn("Falha ao encerrar")(e);
      toast({
        message:
          auto && !pos.hasPrice
            ? "Aguardando a primeira cotação para encerrar."
            : "Não foi possível encerrar: o ativo não tem valor a resgatar.",
      });
    }
  };

  const remove = async () => {
    setConfirmRemove(false);
    try {
      const ids = await repos.investments.removeAsset(asset.id);
      back();
      toast({
        message: "Ativo excluído",
        actionLabel: "Desfazer",
        onAction: () =>
          void repos.investments
            .restoreAsset(asset.id, ids)
            .catch(warn("Falha ao desfazer")),
      });
    } catch (e) {
      warn("Falha ao excluir o ativo")(e);
      toast({ message: "Não foi possível excluir o ativo." });
    }
  };

  return (
    <Screen
      header={
        <BackHeader
          title={title}
          subtitle={eyebrow}
          backLabel="Investimentos"
          fallback="/financas/investimentos"
          right={
            <>
              {wide && !pos.closed && <Button label="Resgatar" variant="neutral" size="compact" selfAlign="center" onPress={() => openSheet("withdrawal")} />}
              <IconButton icon={Ellipsis} label="Mais opções" onPress={() => setMenu(true)} />
            </>
          }
        />
      }
      footer={
        wide ? (
          <Button label="Aportar" icon={Plus} onPress={() => openSheet("contribution")} />
        ) : (
        <View style={s.footer}>
          {!pos.closed && <Button label="Resgatar" icon={ArrowUpFromLine} variant="secondary" grow onPress={() => openSheet("withdrawal")} />}
          <Button label="Aportar" icon={Plus} grow onPress={() => openSheet("contribution")} />
        </View>
        )
      }
    >
      <Columns
 side={<Reveal>
        <Block>
          <SectionHeader title="Sua posição" />
          <PositionCard items={position} />
        </Block>

        {shares && pos.result !== 0 && (
          <ReturnSources
            total={signed(pos.result)}
            totalTone={resultColor}
            growth={growth}
            dividends={pos.income}
            note={`Você investiu ${money(pos.invested)}. Somando o que as cotas valorizaram e o que caiu na conta, o retorno é de ${shareText(pos.pct).replace("-", "−")}.`}
            signed={signed}
          />
        )}

        {(shares || paid12 > 0) && (
          <Block>
            <SectionHeader title="Proventos" {...(paid12 > 0 ? { meta: `${money(paid12)} em 12 meses` } : { actionLabel: "Registrar", onAction: () => openSheet("dividend") })} />
            {paid12 > 0 ? (
              <DividendCard
                months={dividends}
                last={lastPaid && { value: money(lastPaid.amount_cents), sub: [perUnit(lastPaid), dm(lastPaid.date)].filter(Boolean).join(" · ") }}
                yieldText={pos.invested > 0 ? shareText(paid12 / pos.invested) : "—"}
                summary={`${money(paid12)} em proventos nos últimos 12 meses`}
              />
            ) : (
              <Card padding="sm">
                <Text variant="small" tone="tertiary">
                  Nenhum provento registrado nos últimos 12 meses.
                </Text>
              </Card>
            )}
          </Block>
        )}

        <Block>
          <SectionHeader title="Sobre o ativo" />
          <AboutCard rows={about} />
        </Block>

        <Block>
          <SectionHeader title="Movimentos" actionLabel={allMoves || movements.length > history.length ? (allMoves ? "Ver menos" : "Ver todos") : undefined} onAction={() => setAllMoves((v) => !v)} />
          {history.length === 0 ? (
            <Card padding="sm">
              <Text variant="small" tone="tertiary">
                Nenhum movimento ainda. Comece por um aporte.
              </Text>
            </Card>
          ) : (
            <InvestList>
              {history.map((m) => {
                const row = moveRow(m);
                return (
                  <EventRow
                    key={m.id}
                    icon={MOVE_ICONS[m.kind]}
                    hue={moduleHue.investments}
                    title={row.title}
                    sub={[m.date.slice(0, 4) === today.slice(0, 4) ? dm(m.date) : dmy(m.date), row.sub].filter(Boolean).join(" · ")}
                    value={row.value}
                    valueTone={toneOf(row.tone ?? "primary", "primary")}
                    onPress={() => setSheet({ kind: m.kind, editing: m })}
                  />
                );
              })}
            </InvestList>
          )}
        </Block>

        <Block>
          <SectionHeader title="Vínculos" meta={linked.notes.length > 0 ? `${linked.notes.length} ${linked.notes.length === 1 ? "nota" : "notas"}` : undefined} />
          <InvestList>
            {linked.notes.length > 0 ? (
              linked.notes.map((n) => (
                <EventRow key={n.id} icon={StickyNote} hue={moduleHue.notes} title={n.title === null ? "Nota indisponível" : n.title || "Sem título"} sub="Nota · liga para este ativo" onPress={() => void openTarget("note", n.id)} />
              ))
            ) : (
              <EventRow icon={StickyNote} hue={moduleHue.notes} title="Vincular nota" sub="Nenhuma nota liga para este ativo" onPress={() => setPanel("links")} />
            )}
          </InvestList>
        </Block>
      </Reveal>}
>
<Reveal>

        <View style={s.hero}>
          <View style={s.heroLabel}>
            <View style={[s.heroIcon, { backgroundColor: iconColors.soft }]}>
              <Icon icon={KIND_ICONS[asset.kind]} size={t.icon.size - t.space[0.5]} rawColor={iconColors.strong} />
            </View>
            <Text variant="small" tone="tertiary" numberOfLines={1} style={s.shrink}>
              {`Seu saldo em ${title}`}
            </Text>
          </View>
          <Text variant="balance" numeric numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Seu saldo ${money(pos.current)}`}>
            <Grown value={pos.current}>{(k) => balance(Math.round(pos.current * k))}</Grown>
          </Text>
          {!pos.closed && month.pct.length > 1 && (
            <View style={s.tagLine}>
              <Tag large icon={monthPct < 0 ? TrendingDown : TrendingUp} tone={hidden ? "neutral" : monthPct < 0 ? "danger" : "success"} label={`${signed(month.gain)} · ${pctSigned(monthPct).slice(1)}`} />
              <Text variant="caption" tone="tertiary">
                no mês
              </Text>
            </View>
          )}
          <View style={s.quoteLine}>
            <Icon icon={auto ? Radio : Pencil} size={t.icon.tiny} color="textTertiary" />
            <Text variant="note" tone={missing ? "warning" : "tertiary"} numeric style={s.shrink}>
              {quoteLine}
            </Text>
            {auto && !pos.closed && (
              <RefreshLink busy={refreshing} onPress={() => void refresh(true).then((ok) => (ok ? setRedraw((n) => n + 1) : toast({ message: "Não foi possível atualizar a cotação agora. Confira a conexão." })))} />
            )}
          </View>
        </View>

        {chart.values.length > 1 && (
<Block fill>
          <Card padding="none" gap={t.space[3.5]} style={s.chartCard}>
            <InvestLineChart
              series={[{ values: chart.values, label: chart.kind === "price" ? "Preço" : "Valor" }]}
              dates={chart.dates}
              points={PERIOD_POINTS[period]}
              reference={chart.reference ? { value: chart.reference.value, label: `${chart.reference.label} ${money(chart.reference.value)}` } : null}
              formatTick={(v) => (hidden ? MONEY_MASK : tickMoney(Math.round(v)))}
              wideScale={Math.max(...chart.values) >= 100_000}
              header={(at) => {
                const k = at?.index ?? chart.values.length - 1;
                const change = changeAt(k);
                const what = chart.kind === "price" ? "Preço" : "Valor";
                return (
                  <ChartHeader
                    caption={at ? `${what} em ${at.day}` : chart.kind === "price" ? "Preço por unidade hoje" : "Valor do ativo hoje"}
                    value={money(chart.values[k]!)}
                    badge={`${signedPct(change)} ${span}`}
                    badgeTone={hidden ? "neutral" : change < 0 ? "danger" : "success"}
                  />
                );
              }}
              resetKey={`${period}-${redraw}`}
              accessibilityLabel={`${chart.kind === "price" ? "Preço" : "Valor"} de ${money(chart.values[0]!)} para ${money(chart.values.at(-1)!)} no período`}
            />
            <SegmentedControl label="Período" shape="block" compact options={PERIODS} value={period} onChange={setPeriod} />
          </Card>
</Block>
        )}

        <AIInsight
          label="Glife IA"
          text={headline.text}
          actionLabel={headline.reminder ? "Criar lembrete" : "Ver impacto"}
          onAction={() =>
            headline.reminder
              ? router.push({ pathname: "/agenda/lembrete/novo", params: { data: headline.reminder.date, titulo: headline.reminder.title } })
              : setPanel("reading")
          }
        />

</Reveal>
</Columns>

      <Sheet visible={panel !== null} onClose={() => setPanel(null)} title={panel === "stats" ? "Estatísticas" : panel === "links" ? "Vínculos" : "Leitura dos números"} subtitle={title}>
        <ScrollView style={s.sheetScroll}>
          {panel === "links" && <LinkedNotesField state={linked} />}
          {panel === "stats" && <AssetStatsGrid stats={stats} money={money} auto={auto} />}
          {panel === "reading" && p && (
            <AssetInsightPanel
              assetName={title}
              linked={linked}
              today={today}
              answer={(q) => assetInsight(q, { asset, position: pos, stats, portfolio: p, targets: snap.targets, movements, money, titleOf: assetTitle })}
            />
          )}
        </ScrollView>
      </Sheet>

      <MovementSheet
        visible={!!sheet}
        asset={asset}
        movements={movements}
        accounts={accounts}
        editing={sheet?.editing ?? null}
        initialKind={sheet?.kind ?? "contribution"}
        today={today}
        onClose={closeSheet}
        onSave={saveMovement}
        onDelete={(m) => void deleteMovement(m)}
      />

      <Sheet
        visible={menu}
        onClose={() => setMenu(false)}
        title={title}
        subtitle={`${money(pos.current)} · ${movements.length === 1 ? "1 movimento" : `${movements.length} movimentos`}`}
      >
        <Reveal>
          {(
            [
              [MessageCircleQuestion, "Leitura dos números", "reading"],
              [ChartNoAxesColumn, "Estatísticas", "stats"],
              [Link2, "Vincular notas", "links"],
            ] as const
          ).map(([icon, label, key]) => (
            <ActionRow
              key={key}
              icon={icon}
              label={label}
              onPress={() => {
                setMenu(false);
                setPanel(key);
              }}
            />
          ))}
          <ActionRow icon={TrendingUp} label="Registrar rendimento" onPress={() => openSheet("income")} />
          <ActionRow icon={Coins} label="Registrar provento" onPress={() => openSheet("dividend")} />
          {!auto && <ActionRow icon={RefreshCw} label="Informar valor de hoje" onPress={() => openSheet("quote")} />}
          <ActionRow
            icon={Pencil}
            label="Editar"
            onPress={() => {
              setMenu(false);
              edit();
            }}
          />
          {!pos.closed && (
            <ActionRow
              icon={Archive}
              label="Encerrar"
              aside="Resgata o valor atual"
              onPress={() => void close()}
            />
          )}
          <ActionRow
            icon={Trash2}
            label="Excluir"
            tone="danger"
            color="danger"
            onPress={() => {
              setMenu(false);
              setConfirmRemove(true);
            }}
          />
        </Reveal>
      </Sheet>
      <Dialog
        visible={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title="Excluir ativo?"
        message="O ativo e seu histórico serão excluídos. Aportes e resgates vinculados deixam de afetar os saldos. Os dividendos recebidos saem dos extratos e das receitas do mês, reduzindo o saldo das contas."
        actions={
          <View style={s.dialogActions}>
            <View style={s.dialogAction}>
              <Button label="Cancelar" variant="neutral" fullWidth onPress={() => setConfirmRemove(false)} />
            </View>
            <View style={s.dialogAction}>
              <Button label="Excluir" variant="ghostDanger" fullWidth onPress={() => void remove()} />
            </View>
          </View>
        }
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  shrink: { flexShrink: 1 },
  hero: { gap: t.space[1.5] },
  quoteLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space[1.5],
    flexWrap: "wrap",
    marginTop: t.space[1.5],
  },
  tagLine: { flexDirection: "row", alignItems: "center", gap: t.space[2], flexWrap: "wrap", marginTop: t.space[0.5] },
  chartCard: { flexGrow: 1, paddingTop: t.space[4.5], paddingHorizontal: t.space[4], paddingBottom: t.space[4] },
  heroIcon: { width: t.size.heroIcon, height: t.size.heroIcon, borderRadius: t.radius.heroIcon, alignItems: "center", justifyContent: "center" },
  heroLabel: { flexDirection: "row", alignItems: "center", gap: t.space[2.5], marginBottom: t.space[1] },
  footer: { flexDirection: "row", gap: t.space[3] },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  dialogActions: { flex: 1, flexDirection: "row", gap: t.space[2.5] },
  dialogAction: { flex: 1 },
}));
