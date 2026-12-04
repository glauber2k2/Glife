import { describe, expect, it } from "vitest";

import {
  assetReturns,
  cdiReturns,
  newInvestmentAsset,
  newInvestmentMovement,
  periodReturns,
  portfolio,
  portfolioReturns,
  type InvestmentAsset,
  type InvestmentMovement,
  type InvestmentMovementDraft,
} from "../index.ts";

const USER = "11110000-0000-4000-8000-000000000001";
const CONTA = "22220000-0000-4000-8000-000000000001";
const HOJE = "2026-12-10";
const manual = () => newInvestmentAsset({ name: "CDB", kind: "fixed_income" }, USER);
const mv = (a: InvestmentAsset, kind: InvestmentMovement["kind"], date: string, amount: number, extra: Partial<InvestmentMovementDraft> = {}) =>
  newInvestmentMovement({ asset_id: a.id, kind, date, amount_cents: amount, ...extra }, USER);
const last = <T,>(xs: readonly T[]) => xs.at(-1)!;

describe("rentabilidade", () => {
  it("aporte não conta como ganho", () => {
    const a = manual();
    const r = assetReturns(a, [mv(a, "contribution", "2026-12-01", 1000), mv(a, "contribution", "2026-12-05", 9000)], [], HOJE);
    expect(last(r)).toMatchObject({ value: 10_000, gain: 0, factor: 1 });
  });

  it("valorização e rendimento contam; resgate não conta como perda", () => {
    const a = manual();
    const r = assetReturns(a, [mv(a, "contribution", "2026-12-01", 1000), mv(a, "income", "2026-12-03", 100), mv(a, "withdrawal", "2026-12-05", 550)], [], HOJE);
    expect(last(r).gain).toBe(100);
    expect(last(r).factor).toBeCloseTo(1.1);
  });

  it("ativo que já veio com lucro antes do cadastro não vira ganho de um dia", () => {
    const antigo = manual();
    const novo = manual();
    const ms = [mv(antigo, "contribution", "2026-12-01", 10_000), mv(novo, "contribution", "2026-12-05", 1000), mv(novo, "quote", "2026-12-05", 5000)];
    const r = portfolioReturns(portfolio([antigo, novo], ms, HOJE), ms, new Map(), HOJE);
    expect(last(r.total)).toMatchObject({ value: 15_000, gain: 0, factor: 1 });
    expect(last(r.byAsset.get(novo.id)!)).toMatchObject({ value: 5000, gain: 0 });
  });

  it("dividendo pago numa conta entra no retorno", () => {
    const a = newInvestmentAsset({ name: "ITSA4", kind: "stocks", quote_symbol: "ITSA4", last_price_e8: 1_000_000_000, last_price_at: "2026-12-10T12:00:00.000Z" }, USER);
    const ms = [mv(a, "contribution", "2026-12-01", 10_000, { quantity: 1_000_000_000 }), mv(a, "income", "2026-12-05", 500, { account_id: CONTA })];
    const r = assetReturns(a, ms, [{ date: "2026-12-01", closeE8: 1_000_000_000 }], HOJE);
    expect(last(r).gain).toBe(500);
    expect(last(r).factor).toBeCloseTo(1.05);
  });

  it("um aporte grande numa carteira quase vazia não distorce o percentual", () => {
    const a = newInvestmentAsset({ name: "X", kind: "stocks", quote_symbol: "XXXX3", last_price_e8: 1_010_000_000, last_price_at: "2026-12-10T12:00:00.000Z" }, USER);
    const ms = [mv(a, "contribution", "2026-12-01", 10, { quantity: 1_000_000 }), mv(a, "contribution", "2026-12-05", 100_000, { quantity: 10_000_000_000 })];
    const r = assetReturns(a, ms, [{ date: "2026-12-01", closeE8: 1_000_000_000 }, { date: "2026-12-05", closeE8: 1_010_000_000 }], HOJE);
    expect(last(r).factor).toBeLessThan(1.03);
  });

  it("sem movimentos não há pontos", () => {
    expect(assetReturns(manual(), [], [], HOJE)).toEqual([]);
  });
});

describe("período", () => {
  it("recomeça do zero no primeiro dia da janela", () => {
    const a = manual();
    const ms = [mv(a, "contribution", "2026-01-01", 1000), mv(a, "income", "2026-03-01", 1000), mv(a, "income", "2026-12-01", 200)];
    const r = periodReturns(assetReturns(a, ms, [], HOJE), "1M", HOJE);
    expect(r.pct[0]).toBe(0);
    expect(last(r.pct)).toBeCloseTo(0.1);
    expect(r.gain).toBe(200);
    expect(r.dates).toHaveLength(r.pct.length);
  });
  it("vazio continua vazio", () => {
    expect(periodReturns([], "1A", HOJE)).toEqual({ dates: [], pct: [], gain: 0 });
  });
});

describe("CDI", () => {
  const dates = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  it("acumula a taxa de cada dia útil depois do início; fim de semana repete", () => {
    const r = cdiReturns([{ date: "2026-12-01", pct: 9 }, { date: "2026-12-02", pct: 1 }, { date: "2026-12-04", pct: 1 }], dates)!;
    expect(r[0]).toBe(0);
    expect(r[1]).toBeCloseTo(0.01);
    expect(r[2]).toBeCloseTo(0.01);
    expect(r[3]).toBeCloseTo(0.0201);
  });
  it("some quando as taxas não cobrem o começo ou estão velhas", () => {
    expect(cdiReturns([], dates)).toBeNull();
    expect(cdiReturns([{ date: "2026-12-20", pct: 1 }], dates)).toBeNull();
    expect(cdiReturns([{ date: "2026-10-01", pct: 1 }], dates)).toBeNull();
  });
});
