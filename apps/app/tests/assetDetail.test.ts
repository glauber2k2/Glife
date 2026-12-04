import { QTY_SCALE, newInvestmentAsset, newInvestmentMovement, type InsightBlock, type InvestmentAsset } from '@glife/domain/finance';
import { describe, expect, it } from 'vitest';

import { assetChartData, assetHeadline, assetQuestionPrompt, insightNote } from '../src/features/finance/components/assetDetail';

const USER = '11110000-0000-4000-8000-000000000001';
const E8 = (r: number) => Math.round(r * 1e8);

describe('gráfico do ativo', () => {
  const itsa: InvestmentAsset = { ...newInvestmentAsset({ name: 'Itaúsa', kind: 'stocks', quote_symbol: 'ITSA4' }, USER), last_price_e8: E8(11) };
  const ms = [
    newInvestmentMovement({ asset_id: itsa.id, kind: 'contribution', amount_cents: 10000, quantity: 10 * QTY_SCALE, date: '2026-11-20' }, USER),
    newInvestmentMovement({ asset_id: itsa.id, kind: 'contribution', amount_cents: 21000, quantity: 20 * QTY_SCALE, date: '2026-11-25' }, USER),
  ];
  const prices = [
    { date: '2026-11-19', closeE8: E8(9.5) },
    { date: '2026-11-20', closeE8: E8(10) },
    { date: '2026-11-25', closeE8: E8(10.5) },
    { date: '2026-11-27', closeE8: E8(11) },
  ];

  it('automático: preço em centavos, linha do preço médio', () => {
    const d = assetChartData(itsa, ms, prices, '2026-11-27', 'Tudo');
    expect(d.kind).toBe('price');
    expect(d.values).toEqual([950, 1000, 1050, 1100]);
    expect(d.reference).toEqual({ value: 1033, label: 'Seu preço médio' });
  });

  it('manual: valor dia a dia, sem preço médio', () => {
    const cdb = newInvestmentAsset({ name: 'CDB', kind: 'fixed_income', quote_symbol: null }, USER);
    const m = [newInvestmentMovement({ asset_id: cdb.id, kind: 'contribution', amount_cents: 100000, date: '2026-11-25' }, USER)];
    const d = assetChartData(cdb, m, [], '2026-11-27', 'Tudo');
    expect(d.kind).toBe('value');
    expect(d.values).toEqual([100000, 100000, 100000]);
    expect(d.reference).toBeNull();
  });

  it('automático sem histórico cai no valor dia a dia', () => {
    expect(assetChartData(itsa, ms, [], '2026-11-27', 'Tudo').kind).toBe('value');
  });
});

describe('leitura salva como nota', () => {
  it('título com ativo e pergunta; corpo em texto, sem o aviso perder', () => {
    const blocks: InsightBlock[] = [
      { kind: 'text', text: 'Você começou em 06/10/2026.' },
      { kind: 'heading', text: 'A favor' },
      { kind: 'list', tone: 'ok', items: ['Pagou R$ 2,10.'] },
      { kind: 'numbers', items: [{ label: 'Investido', value: 'R$ 627,00' }] },
      { kind: 'disclaimer', text: 'Não é recomendação de compra ou venda.' },
    ];
    expect(insightNote('WEG', 'Vale a pena aportar mais?', blocks, '27/11/2026')).toEqual({
      title: 'Leitura: WEG · Vale a pena aportar mais?',
      body: 'Você começou em 06/10/2026.\n\n## A favor\n\n- Pagou R$ 2,10.\n\n- Investido: R$ 627,00\n\n_Não é recomendação de compra ou venda._\n\n_Gerada pelo Glife em 27/11/2026._',
    });
  });
});

describe('pedido à Glife IA a partir da leitura', () => {
  it('leva a pergunta e a leitura, sem pedir recomendação', () => {
    const blocks: InsightBlock[] = [{ kind: 'text', text: 'Subiu 4% no mês.' }];
    const p = assetQuestionPrompt('Itaúsa', 'Como foi o mês?', blocks, '2026-11-28');
    expect(p.startsWith('Me ajude a entender esta leitura do meu ativo Itaúsa (Como foi o mês?).')).toBe(true);
    expect(p).toContain('Subiu 4% no mês.');
    expect(p).toContain('sem recomendação de compra ou venda');
    expect(p).not.toContain('Gerada pelo Glife');
  });
});

describe('frase da Glife IA sobre o ativo', () => {
  const money = (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',')}`;
  const base = { name: 'HGLG11', kind: 'reits' as const, rate: null, maturity: null, dividends: 0, invested: 453300, next: null, monthPct: -0.0231, share: 0.125, today: '2026-12-04', money };

  it('com próximo provento previsto, oferece lembrar na data', () => {
    expect(assetHeadline({ ...base, dividends: 39750, next: '2026-12-15' })).toEqual({
      text: 'Em 12 meses este fundo pagou R$ 397,50 em proventos, 8,8% do que você investiu. Quer que eu lembre você na próxima data de pagamento?',
      reminder: { date: '2026-12-15', title: 'Provento do HGLG11' },
    });
  });

  it('com vencimento a mais de 30 dias, oferece avisar 30 dias antes', () => {
    expect(assetHeadline({ ...base, name: 'CDB Nubank', kind: 'fixed_income', rate: '120% do CDI', maturity: '2027-12-12' })).toEqual({
      text: 'Rendendo 120% do CDI, este investimento vence em 12/12/2027. Quer que eu avise 30 dias antes do vencimento?',
      reminder: { date: '2027-11-12', title: 'Vencimento do CDB Nubank em 12/12/2027' },
    });
  });

  it('renda fixa com resgate em até 1 dia serve de reserva', () => {
    expect(assetHeadline({ ...base, name: 'CDB Nubank', kind: 'fixed_income', rate: '120% do CDI', maturity: '2027-12-12', liquidity: 'same_day' }).text).toBe(
      'Rendendo 120% do CDI com liquidez diária, ele faz bem o papel de reserva. Quer que eu avise 30 dias antes do vencimento?',
    );
  });

  it('sem data para lembrar, mostra o peso na carteira e o mês', () => {
    expect(assetHeadline({ ...base, name: 'Bitcoin', kind: 'crypto' })).toEqual({
      text: 'Bitcoin é 12,5% da sua carteira e caiu 2,31% no mês. Quer ver como ele pesa no seu resultado?',
      reminder: null,
    });
  });
});
