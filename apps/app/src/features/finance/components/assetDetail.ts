// Regras puras do detalhe do ativo: o que o gráfico desenha (preço com o preço médio, ou o valor dia a dia) e o texto
// da nota criada a partir de uma "leitura dos números".
import { addDays, assetDaily, assetPosition, isAutoQuoted, slicePeriod, type AssetKind, type InsightBlock, type InvestmentAsset, type InvestmentMovement, type Liquidity, type Period } from '@glife/domain/finance';
import type { PricePoint } from '@glife/domain/quotes';

import { dmy } from './format';
import { ofName, pctSigned, shareText } from './investmentFormat';

export interface AssetChartData {
  kind: 'price' | 'value';
  /** centavos */
  values: number[];
  dates: string[];
  reference: { value: number; label: string } | null;
}

const E14 = 100_000_000_000_000n;

export function assetChartData(asset: InvestmentAsset, movements: readonly InvestmentMovement[], prices: readonly PricePoint[], today: string, period: Period): AssetChartData {
  const mine = movements.filter((m) => m.asset_id === asset.id && m.deleted_at === null);
  if (isAutoQuoted(asset.kind) && prices.length > 1) {
    const pts = slicePeriod(prices, period, today);
    const pos = assetPosition(asset, mine, today);
    const avg = pos.units && pos.units > 0 && pos.invested > 0 ? Math.round(Number((BigInt(pos.invested) * E14) / BigInt(pos.units)) / 1e6) : null;
    return {
      kind: 'price',
      values: pts.map((p) => Math.round(p.closeE8 / 1e6)),
      dates: pts.map((p) => p.date),
      reference: avg !== null ? { value: avg, label: 'Seu preço médio' } : null,
    };
  }
  const daily = slicePeriod(assetDaily(asset, mine, [], today), period, today);
  return {
    kind: 'value',
    values: daily.map((d) => d.value),
    dates: daily.map((d) => d.date),
    reference: null,
  };
}

const REMIND_DAYS_BEFORE = 30;

/** Frase do cartão "Glife IA" e, quando há data para lembrar, o lembrete pronto. */
export function assetHeadline(c: {
  name: string;
  kind: AssetKind;
  rate: string | null;
  maturity: string | null;
  liquidity?: Liquidity | null;
  /** proventos em 12 meses */
  dividends: number;
  invested: number;
  /** data do próximo provento esperado */
  next: string | null;
  monthPct: number;
  /** fração da carteira */
  share: number;
  today: string;
  money: (cents: number) => string;
}): { text: string; reminder: { date: string; title: string } | null } {
  if (c.next && c.dividends > 0 && c.invested > 0)
    return {
      text: `Em 12 meses ${c.kind === 'reits' ? 'este fundo' : 'este ativo'} pagou ${c.money(c.dividends)} em proventos, ${shareText(c.dividends / c.invested)} do que você investiu. Quer que eu lembre você na próxima data de pagamento?`,
      reminder: { date: c.next, title: `Provento ${ofName(c.name)}` },
    };
  const warnAt = c.maturity && addDays(c.maturity, -REMIND_DAYS_BEFORE);
  const reserve = c.rate && c.kind === 'fixed_income' && (c.liquidity === 'same_day' || c.liquidity === 'd1');
  if (c.maturity && warnAt && warnAt > c.today)
    return {
      text: `${reserve ? `Rendendo ${c.rate} com liquidez diária, ele faz bem o papel de reserva` : `${c.rate ? `Rendendo ${c.rate}, este` : 'Este'} investimento vence em ${dmy(c.maturity)}`}. Quer que eu avise ${REMIND_DAYS_BEFORE} dias antes do vencimento?`,
      reminder: { date: warnAt, title: `Vencimento ${ofName(c.name)} em ${dmy(c.maturity)}` },
    };
  return {
    text: `${c.name} é ${shareText(c.share)} da sua carteira e ${c.monthPct < 0 ? 'caiu' : 'subiu'} ${pctSigned(c.monthPct).slice(1)} no mês. Quer ver como ele pesa no seu resultado?`,
    reminder: null,
  };
}

/** Nota (Markdown) com a leitura: título "Leitura: <ativo> · <pergunta>", corpo com os blocos e a data. */
export function insightNote(assetName: string, question: string, blocks: readonly InsightBlock[], date: string): { title: string; body: string } {
  const parts = blocks.map((b) => {
    switch (b.kind) {
      case 'text':
        return b.text;
      case 'heading':
        return `## ${b.text}`;
      case 'list':
        return b.items.map((i) => `- ${i}`).join('\n');
      case 'numbers':
        return b.items.map((i) => `- ${i.label}: ${i.value}`).join('\n');
      case 'range':
        return b.caption;
      case 'allocation':
        return '';
      case 'disclaimer':
        return `_${b.text}_`;
    }
  });
  return { title: `Leitura: ${assetName} · ${question}`, body: [...parts.filter(Boolean), `_Gerada pelo Glife em ${date}._`].join('\n\n') };
}

/** Pedido para a Glife IA a partir da leitura escolhida (o modelo explica; não recomenda compra ou venda). */
export function assetQuestionPrompt(assetName: string, question: string, blocks: readonly InsightBlock[], date: string): string {
  const body = insightNote(assetName, question, blocks, date).body.split('\n\n').slice(0, -1).join('\n\n');
  return `Me ajude a entender esta leitura do meu ativo ${assetName} (${question}). Explique em poucas linhas, sem recomendação de compra ou venda.\n\n${body}`;
}
