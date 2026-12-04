// Investimentos, detalhe do ativo (protótipo "Glife — Investimentos"): saldo, gráfico, posição, de onde vem o retorno,
// proventos, ficha, movimentos e notas, com Aportar e Resgatar presos no rodapé. O menu ⋯ guarda o resto (rendimento,
// dividendo, novo valor, editar, encerrar, excluir). Tudo com desfazer. A cotação vencida é pedida por trás.
import {
  ASSET_KIND_LABELS,
  LIQUIDITY_LABELS,
  accountBalance,
  assetInsight,
  assetPosition,
  assetReturns,
  assetStats,
  dividendMonths,
  isAutoQuoted,
  isPaidDividend,
  liquidityOf,
  periodReturns,
  portfolio,
  quoteSourceOf,
  type Period,
  type InvestmentMovement,
  type MovementKind,
} from "@glife/domain/finance";
import { keyOf } from "@glife/domain/quotes";
import { router, useLocalSearchParams } from "expo-router";
import { Archive, ArrowDownToLine, ArrowUpFromLine, ChartNoAxesColumn, Coins, Ellipsis, MessageCircleQuestion, Pencil, RefreshCw, Trash2, TrendingDown, TrendingUp } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";

import {
  BackHeader,
  Button,
  Card,
  Dialog,
  EmptyState,
  IconButton,
  ListGroup,
  ModuleIcon,
  NavRow,
  Reveal,
  Screen,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Tag,
  Text,
  assetHue,
  makeStyles,
  useTheme,
  useToast,
} from "@/shared/ui";

import { LinkedNotesField, useLinkedNotes } from '@/features/links';

import { MovementSheet, type MovementDraft } from "../components/MovementSheet";
import { AboutCard, DividendCard, PositionCard, ReturnSources, type PositionItem } from "../components/assetBlocks";
import { assetChartData } from "../components/assetDetail";
import { KIND_ICONS } from "../components/assetKindIcons";
import { AssetInsightPanel, AssetStatsGrid, useApplyLinkedNow } from "../components/assetPanels";
import { InvestLineChart } from "../components/charts/InvestLineChart";
import { compactMoney, dayMonth, signedPct } from "../components/charts/chartFormat";
import {
  MONEY_MASK,
  dm,
  dmy,
  todayIso,
  MONTH_NAMES,
} from "../components/format";
import {
  dayTime,
  maturityText,
  pctSigned,
  quantityText,
  shareText,
} from "../components/investmentFormat";
import { ChartHeader } from "../components/investmentOverview";
import { PERIODS, PERIOD_TEXT } from "../components/investmentPanel";
import {
  MOVEMENT_LABELS,
  MovementRow,
  movementIcon,
  resultTone,
} from "../components/investmentRows";
import { ActionRow } from "../components/shoppingSheets";
import { useCountUp } from "../components/ui";
import { useMoneyFormat } from "../hooks/useMoneyFormat";
import { useFinance } from "../hooks/FinanceData";
import { useInvestments, useRefreshQuotes } from "../hooks/useInvestments";
import { useMarketData } from "../hooks/useMarket";
import { goBackOr } from '@/shared/navigation/backNavigation';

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
const RECENT = 4;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const warn = (what: string) => (e: unknown) => console.warn(what, e);

export function InvestmentAssetScreen() {
  const { money, signed, balance, toneOf, hidden } = useMoneyFormat();
  const s = useStyles();
  const t = useTheme();
  const toast = useToast();
  const today = todayIso();
  const { id, movementId, action } = useLocalSearchParams<{ id: string; movementId?: string; action?: string }>();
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
  const current = useCountUp(pos?.current ?? 0);
  const [panel, setPanel] = useState<"stats" | "reading" | null>(null);
  const [allMoves, setAllMoves] = useState(false);
  const [period, setPeriod] = useState<Period>("1A");
  const { book } = useMarketData(snap);
  const prices = asset ? (book.get(asset.id) ?? []) : [];
  const linked = useLinkedNotes("asset", id);
  useApplyLinkedNow(linked, id);
  // Só a leitura usa a carteira inteira (peso do ativo e metas).
  const p = snap && panel === "reading" ? portfolio(snap.assets, snap.movements, today) : null;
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
  const eyebrow = [
    ASSET_KIND_LABELS[asset.kind],
    asset.institution,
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
      : pos.lastQuoteDate
        ? `Última cotação em ${dmy(pos.lastQuoteDate)}`
        : "Sem cotação ainda";
  const unitPrice =
    asset.last_price_e8 !== null ? Math.round(asset.last_price_e8 / 1e6) : null;
  const stats = assetStats(asset, pos, movements, prices, today);
  const chart = assetChartData(asset, movements, prices, today, period);
  const avgCents =
    auto && pos.units && pos.units > 0 && pos.invested > 0
      ? Math.round(pos.invested / (pos.units / 1e8))
      : null;

  // Histórico por mês, mais recente primeiro.
  const history = [...movements].reverse().slice(0, allMoves ? undefined : RECENT);
  const months: { key: string; label: string; items: InvestmentMovement[] }[] =
    [];
  for (const m of history) {
    const key = m.date.slice(0, 7);
    let g = months.at(-1);
    if (!g || g.key !== key) {
      g = {
        key,
        label: `${capital(MONTH_NAMES[Number(key.slice(5, 7)) - 1]!)} ${key.slice(0, 4)}`,
        items: [],
      };
      months.push(g);
    }
    g.items.push(m);
  }

  const returns = assetReturns(asset, movements, prices, today);
  const month = periodReturns(returns, "1M", today);
  const monthPct = month.pct.at(-1) ?? 0;
  const inPeriod = periodReturns(returns, period, today);
  /** Variação até o índice: preço nos automáticos; nos manuais, rentabilidade (aporte não conta como alta). */
  const changeAt = (i: number) => (chart.kind === "price" ? (chart.values[0] ? chart.values[i]! / chart.values[0] - 1 : 0) : (inPeriod.pct[i] ?? 0));
  const unit = asset.kind === "crypto" ? "Quantidade" : "Cotas";
  // Ativo mais novo que o período: o número é desde o início.
  const periodText = chart.kind !== "price" && inPeriod.dates[0] === returns[0]?.date ? PERIOD_TEXT.Tudo : PERIOD_TEXT[period];
  const position: PositionItem[] = [
    ...(auto && pos.units !== null ? [{ label: unit, value: quantityText(Math.max(pos.units, 0)) }] : []),
    ...(avgCents !== null ? [{ label: "Preço médio", value: money(avgCents) }] : []),
    ...(auto && unitPrice !== null ? [{ label: "Preço atual", value: unitPrice > 0 ? money(unitPrice) : "< R$ 0,01" }] : []),
    { label: "Aplicado", value: money(pos.invested) },
    { label: "Resultado", value: signed(pos.result), tone: toneOf(resultTone(pos.result), "primary") },
    { label: "Rentabilidade", value: pctSigned(pos.pct), tone: toneOf(resultTone(pos.result), "primary") },
  ];
  const dividends = dividendMonths(asset, movements, today);
  const dividendTotal = dividends.reduce((sum, m) => sum + m.total, 0);
  const lastPaid = [...movements].reverse().find((m) => m.kind === "income" && (auto || isPaidDividend(m))) ?? null;
  const liquidity = liquidityOf(asset);
  const daysLeft = asset.maturity_date ? Math.round((Date.parse(asset.maturity_date) - Date.parse(today)) / 86_400_000) : 0;
  const about = [
    { label: "Tipo", value: ASSET_KIND_LABELS[asset.kind] },
    { label: "Taxa", value: asset.rate_label ?? "" },
    { label: "Vencimento", value: asset.maturity_date ? `${dmy(asset.maturity_date)} · ${maturityText(daysLeft)}` : "" },
    { label: "Liquidez", value: liquidity ? LIQUIDITY_LABELS[liquidity] : "" },
    { label: "Onde está", value: asset.institution },
    { label: "Observação", value: asset.notes },
  ].filter((r) => r.value);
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
      goBackOr('/financas/investimentos');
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
      footer={
        <View style={s.footer}>
          {!pos.closed && <Button label="Resgatar" icon={ArrowUpFromLine} variant="secondary" grow onPress={() => openSheet("withdrawal")} />}
          <Button label="Aportar" icon={ArrowDownToLine} grow onPress={() => openSheet("contribution")} />
        </View>
      }
    >
      <BackHeader
        title={asset.name}
        subtitle={eyebrow}
        backLabel="Investimentos"
        fallback="/financas/investimentos"
        right={<IconButton icon={Ellipsis} label="Mais opções" onPress={() => setMenu(true)} />}
      />

      <Reveal>
        <View style={s.hero}>
          <View style={s.heroLabel}>
            <ModuleIcon icon={KIND_ICONS[asset.kind]} hue={assetHue[asset.kind]} size="sm" />
            <Text variant="small" tone="tertiary" style={s.shrink}>
              Seu saldo
            </Text>
          </View>
          <Text variant="big" numeric numberOfLines={1} adjustsFontSizeToFit accessibilityLabel={`Seu saldo ${money(pos.current)}`}>
            {balance(current)}
          </Text>
          {!pos.closed && month.pct.length > 1 && (
            <View style={s.quoteLine}>
              <Tag large icon={monthPct < 0 ? TrendingDown : TrendingUp} tone={hidden ? "neutral" : monthPct < 0 ? "danger" : "success"} label={`${signed(month.gain)} · ${pctSigned(monthPct)}`} />
              <Text variant="caption" tone="tertiary">
                no último mês
              </Text>
            </View>
          )}
          <View style={s.quoteLine}>
            <Text variant="caption" tone={missing ? "warning" : "tertiary"} numeric style={s.shrink}>
              {quoteLine}
            </Text>
            {!pos.closed && (
              <Pressable
                accessibilityRole="button"
                disabled={refreshing}
                onPress={() =>
                  auto
                    ? void refresh(true).then((ok) => !ok && toast({ message: "Não foi possível atualizar a cotação agora. Confira a conexão." }))
                    : openSheet("quote")
                }
                hitSlop={t.touch.hitSlop}
              >
                <Text variant="caption" tone="accent" style={s.semibold}>
                  {refreshing ? "Atualizando…" : auto ? "Atualizar" : "Informar valor"}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        {chart.values.length > 1 && (
          <Card gap={t.space[3.5]}>
            <InvestLineChart
              series={[{ values: chart.values, color: t.colors.accent, area: true, label: chart.kind === "price" ? "Preço" : "Valor" }]}
              dates={chart.dates}
              reference={chart.reference ? { value: chart.reference.value, label: `${chart.reference.label} ${money(chart.reference.value)}` } : null}
              marks={chart.marks}
              formatTick={(v) => (hidden ? MONEY_MASK : v < 100_000 ? money(Math.round(v)) : compactMoney(v).replace(/^R\$\s*/, ''))}
              header={(i) => {
                const k = i ?? chart.values.length - 1;
                const change = changeAt(k);
                const what = chart.kind === "price" ? "Preço por unidade" : "Valor do ativo";
                return (
                  <ChartHeader
                    caption={i === null ? `${what} hoje` : `${what} em ${dayMonth(chart.dates[k]!)}`}
                    value={money(chart.values[k]!)}
                    badge={`${signedPct(change)}${i === null ? ` ${periodText}` : ""}`}
                    badgeTone={hidden ? "neutral" : change < 0 ? "danger" : "success"}
                  />
                );
              }}
              resetKey={period}
              accessibilityLabel={`${chart.kind === "price" ? "Preço" : "Valor"} de ${money(chart.values[0]!)} para ${money(chart.values.at(-1)!)} no período`}
            />
            <SegmentedControl label="Período" shape="pill" fullWidth options={PERIODS} value={period} onChange={setPeriod} />
          </Card>
        )}

        <View style={s.group}>
          <SectionHeader title="Sua posição" />
          <PositionCard items={position} />
        </View>

        {auto && pos.income > 0 && (
          <ReturnSources total={signed(pos.result)} totalTone={toneOf(resultTone(pos.result), "primary")} growth={pos.result - pos.income} dividends={pos.income} signed={signed} />
        )}

        {(dividendTotal > 0 || asset.kind === "stocks" || asset.kind === "reits") && (
          <View style={s.group}>
            <SectionHeader title="Proventos" actionLabel="Registrar" onAction={() => openSheet("dividend")} />
            {dividendTotal > 0 ? (
              <DividendCard
                months={dividends}
                last={lastPaid && { value: money(lastPaid.amount_cents), sub: dmy(lastPaid.date) }}
                yieldText={pos.invested > 0 ? shareText(dividendTotal / pos.invested) : "—"}
                summary={`${money(dividendTotal)} em proventos nos últimos 12 meses`}
              />
            ) : (
              <EmptyState compact message="Nenhum provento registrado nos últimos 12 meses." />
            )}
          </View>
        )}

        <View style={s.group}>
          <SectionHeader title="Entender este ativo" />
          <ListGroup>
            <NavRow icon={MessageCircleQuestion} module="investments" iconSize="md" label="Leitura dos números" meta="Perguntas prontas e Glife IA" onPress={() => setPanel("reading")} />
            <NavRow icon={ChartNoAxesColumn} module="investments" iconSize="md" label="Estatísticas" meta="Oscilação, quedas e rendimentos" onPress={() => setPanel("stats")} />
          </ListGroup>
        </View>

        <View style={s.group}>
          <SectionHeader title="Sobre o ativo" actionLabel="Editar" onAction={() => router.push({ pathname: "/financas/investimento/editar/[id]", params: { id: asset.id } })} />
          <AboutCard rows={about} />
        </View>

        <View style={s.group}>
        <SectionHeader
          title="Movimentos"
          actionLabel={movements.length > RECENT ? (allMoves ? "Ver menos" : "Ver todos") : undefined}
          onAction={() => setAllMoves((v) => !v)}
        />
        {months.length === 0 ? (
          <EmptyState compact message="Nenhum movimento ainda. Comece por um aporte." />
        ) : (
          months.map((g) => (
            <View key={g.key} style={s.month}>
              <Text
                variant="small"
                tone="secondary"
                style={s.semibold}
              >
                {g.label}
              </Text>
              <ListGroup>
                {g.items.map((m) => {
                  const negative =
                    m.kind === "withdrawal" ||
                    (m.kind === "income" && m.amount_cents < 0);
                  const qty =
                    m.quantity !== null
                      ? `${quantityText(m.quantity)} ${asset.kind === "crypto" ? "un." : "cotas"}`
                      : "";
                  return (
                    <MovementRow
                      key={m.id}
                      icon={movementIcon(m.kind, m.amount_cents)}
                      label={isPaidDividend(m) ? "Dividendo" : MOVEMENT_LABELS[m.kind]}
                      sub={[dm(m.date), qty, accountName(m.account_id), m.notes]
                        .filter(Boolean)
                        .join(" · ")}
                      amount={
                        m.kind === "quote"
                          ? money(m.amount_cents)
                          : signed(
                              negative
                                ? -Math.abs(m.amount_cents)
                                : Math.abs(m.amount_cents),
                            )
                      }
                      muted={m.kind === "quote"}
                      onPress={() => setSheet({ kind: m.kind, editing: m })}
                    />
                  );
                })}
              </ListGroup>
            </View>
          ))
        )}
        </View>

        <View style={s.group}>
          <SectionHeader title="Vínculos" />
          <LinkedNotesField state={linked} />
        </View>
      </Reveal>

      <Sheet visible={panel !== null} onClose={() => setPanel(null)} title={panel === "stats" ? "Estatísticas" : "Leitura dos números"} subtitle={asset.name}>
        <ScrollView style={s.sheetScroll}>
          {panel === "stats" && <AssetStatsGrid stats={stats} money={money} auto={auto} />}
          {panel === "reading" && p && (
            <AssetInsightPanel
              assetName={asset.name}
              linked={linked}
              today={today}
              answer={(q) => assetInsight(q, { asset, position: pos, stats, portfolio: p, targets: snap.targets, movements, money })}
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
        title={asset.name}
        subtitle={`${money(pos.current)} · ${movements.length === 1 ? "1 movimento" : `${movements.length} movimentos`}`}
      >
        <Reveal>
          <ActionRow icon={TrendingUp} label="Registrar rendimento" onPress={() => openSheet("income")} />
          <ActionRow icon={Coins} label="Registrar dividendo" onPress={() => openSheet("dividend")} />
          {!auto && <ActionRow icon={RefreshCw} label="Informar valor de hoje" onPress={() => openSheet("quote")} />}
          <ActionRow
            icon={Pencil}
            label="Editar"
            onPress={() => {
              setMenu(false);
              router.push({
                pathname: "/financas/investimento/editar/[id]",
                params: { id: asset.id },
              });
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
  semibold: { fontFamily: t.type.button.font },
  shrink: { flexShrink: 1 },
  hero: { gap: t.space[1.5] },
  quoteLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: t.space[3],
    flexWrap: "wrap",
  },
  heroLabel: { flexDirection: "row", alignItems: "center", gap: t.space[2.5] },
  group: { gap: t.space[3] },
  footer: { flexDirection: "row", gap: t.space[3] },
  sheetScroll: { flexGrow: 0, flexShrink: 1 },
  dialogActions: { flex: 1, flexDirection: "row", gap: t.space[2.5] },
  dialogAction: { flex: 1 },
  month: { gap: t.space[2] },
}));
