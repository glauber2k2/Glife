import { describe, expect, it } from "vitest";

import {
  QTY_SCALE,
  emergencyReserve,
  expectedDividend,
  newInvestmentAsset,
  newInvestmentMovement,
  portfolio,
  portfolioInsight,
  type ChartEntry,
  type InvestmentAsset,
} from "../index.ts";

const USER = "11110000-0000-4000-8000-000000000001";
const HOJE = "2026-12-04";
const fii = newInvestmentAsset({ name: "HGLG11", kind: "reits", quote_symbol: "HGLG11" }, USER);
const move = (a: InvestmentAsset, kind: "contribution" | "income", date: string, amount: number, quantity: number | null = null) =>
  newInvestmentMovement({ asset_id: a.id, kind, amount_cents: amount, quantity, date }, USER);

describe("próximo provento estimado pelo histórico", () => {
  const compra = move(fii, "contribution", "2026-08-10", 300_000, 20 * QTY_SCALE);

  it("repete o intervalo e o valor por cota, com as cotas de hoje", () => {
    const ms = [
      compra,
      move(fii, "income", "2026-10-15", 2000),
      move(fii, "income", "2026-11-15", 2200),
      move(fii, "contribution", "2026-11-20", 150_000, 10 * QTY_SCALE),
    ];
    expect(expectedDividend(fii, ms, HOJE)).toEqual({ date: "2026-12-15", amount: 3300, units: 30 * QTY_SCALE });
  });

  it("pagamento trimestral é esperado três meses depois", () => {
    const ms = [compra, move(fii, "income", "2026-08-30", 2000), move(fii, "income", "2026-11-30", 2000)];
    expect(expectedDividend(fii, ms, HOJE)?.date).toBe("2027-02-28");
  });

  it("um pagamento só, ou data que já passou, não vira previsão", () => {
    expect(expectedDividend(fii, [compra, move(fii, "income", "2026-11-15", 2200)], HOJE)).toBeNull();
    expect(expectedDividend(fii, [compra, move(fii, "income", "2026-08-15", 2200), move(fii, "income", "2026-09-15", 2200)], HOJE)).toBeNull();
  });
});

describe("reserva de emergência", () => {
  const cdb = newInvestmentAsset({ name: "CDB", kind: "fixed_income", liquidity: "same_day" }, USER);
  const travado = newInvestmentAsset({ name: "LCI", kind: "fixed_income", liquidity: "maturity" }, USER);
  const btc = newInvestmentAsset({ name: "Bitcoin", kind: "crypto", quote_symbol: "bitcoin", last_price_e8: 100_000_000_000, last_price_at: `${HOJE}T12:00:00.000Z` }, USER);
  const p = portfolio(
    [cdb, travado, btc],
    [move(cdb, "contribution", "2026-01-10", 800_000), move(travado, "contribution", "2026-01-10", 500_000), move(btc, "contribution", "2026-01-10", 100_000, QTY_SCALE)],
    HOJE,
  );
  const gasto = (month: string, amount: number, planned = false): ChartEntry => ({ kind: "expense", month, date: `${month}-10`, amount, planned }) as ChartEntry;

  it("renda fixa de resgate rápido mais as caixinhas, sobre o gasto médio dos últimos 3 meses fechados", () => {
    const r = emergencyReserve(p, 200_000, [gasto("2026-09", 150_000), gasto("2026-10", 250_000), gasto("2026-11", 200_000), gasto("2026-12", 999_999)], HOJE);
    expect(r).toEqual({ total: 1_000_000, monthly: 200_000, months: 5, goal: 1_200_000, missing: 200_000 });
  });

  it("mês sem gasto não entra na média; sem gasto nenhum não há conta", () => {
    expect(emergencyReserve(p, 0, [gasto("2026-11", 100_000), gasto("2026-10", 5, true)], HOJE)).toMatchObject({ monthly: 100_000, months: 8, missing: 0 });
    expect(emergencyReserve(p, 0, [], HOJE)).toBeNull();
  });

  it("a leitura da reserva mostra quanto cobre e quanto falta", () => {
    const reserve = emergencyReserve(p, 200_000, [gasto("2026-11", 200_000)], HOJE);
    const money = (c: number) => `R$ ${c / 100}`;
    const blocks = portfolioInsight("reserva", { portfolio: p, targets: null, money, reserve });
    expect(blocks[0]).toEqual({ kind: "text", text: "Sua reserva de emergência cobre 5,0 meses de gastos. Faltam R$ 2000 para chegar a 6 meses." });
    expect(portfolioInsight("reserva", { portfolio: p, targets: null, money })[0]).toMatchObject({ kind: "text" });
  });
});
