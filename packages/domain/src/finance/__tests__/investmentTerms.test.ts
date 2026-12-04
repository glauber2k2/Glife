import { describe, expect, it } from "vitest";

import {
  applyInvestmentAssetPatch,
  dividendMonths,
  dividendsSince,
  distribution,
  liquidityOf,
  newInvestmentAsset,
  newInvestmentMovement,
  portfolio,
  quickCash,
  upcomingMaturities,
  type InvestmentAsset,
  type InvestmentMovement,
} from "../index.ts";

const USER = "11110000-0000-4000-8000-000000000001";
const CONTA = "22220000-0000-4000-8000-000000000001";
const HOJE = "2026-12-04";
const cdb = (extra: object = {}) => newInvestmentAsset({ name: "CDB", kind: "fixed_income", institution: "Nubank", ...extra }, USER);
const itsa = () => newInvestmentAsset({ name: "ITSA4", kind: "stocks", quote_symbol: "ITSA4", last_price_e8: 1_000_000_000, last_price_at: "2026-12-04T12:00:00.000Z" }, USER);
const buy = (a: InvestmentAsset, amount: number, quantity: number | null = null) =>
  newInvestmentMovement({ asset_id: a.id, kind: "contribution", amount_cents: amount, quantity, date: "2026-01-10" }, USER);
const carteira = (xs: [InvestmentAsset, InvestmentMovement][]) => portfolio(xs.map((x) => x[0]), xs.map((x) => x[1]), HOJE);

describe("vencimento, taxa e liquidez do ativo", () => {
  it("são opcionais e começam vazios", () => {
    expect(cdb()).toMatchObject({ maturity_date: null, rate_label: null, liquidity: null });
  });

  it("guardam o que o usuário informou e podem ser apagados", () => {
    const a = cdb({ maturity_date: "2027-12-12", rate_label: "120% do CDI", liquidity: "maturity" });
    expect(a).toMatchObject({ maturity_date: "2027-12-12", rate_label: "120% do CDI", liquidity: "maturity" });
    expect(applyInvestmentAssetPatch(a, { maturity_date: null }).maturity_date).toBeNull();
  });

  it("recusam data impossível e liquidez fora da lista", () => {
    expect(() => cdb({ maturity_date: "2027-02-31" })).toThrow();
    expect(() => cdb({ liquidity: "nunca" })).toThrow();
  });

  it("sem informar, a liquidez vem do tipo (ações em 2 dias); CDB fica sem informação", () => {
    expect(liquidityOf(itsa())).toBe("d2");
    expect(liquidityOf(cdb())).toBeNull();
    expect(liquidityOf(cdb({ liquidity: "same_day" }))).toBe("same_day");
  });
});

describe("resgate rápido e vencimentos", () => {
  it("soma só o que dá para resgatar em até 1 dia", () => {
    const a = cdb({ liquidity: "same_day" });
    const b = cdb({ liquidity: "d1" });
    const c = cdb({ liquidity: "maturity" });
    expect(quickCash(carteira([[a, buy(a, 100)], [b, buy(b, 20)], [c, buy(c, 3)]]))).toBe(120);
  });

  it("lista os vencimentos dos ativos abertos, do mais próximo ao mais distante, e mantém o já vencido", () => {
    const longe = cdb({ maturity_date: "2027-12-04" });
    const vencido = cdb({ maturity_date: "2026-12-01" });
    const sem = cdb();
    const r = upcomingMaturities(carteira([[longe, buy(longe, 1)], [vencido, buy(vencido, 1)], [sem, buy(sem, 1)]]), HOJE);
    expect(r.map((x) => [x.asset.id, x.days])).toEqual([[vencido.id, -3], [longe.id, 365]]);
  });
});

describe("distribuição", () => {
  const a = cdb({ institution: "Nubank", liquidity: "same_day" });
  const b = cdb({ institution: "nubank " });
  const c = itsa();
  const p = carteira([[a, buy(a, 600)], [b, buy(b, 200)], [c, buy(c, 200, 20_000_000)]]);

  it("por instituição junta nomes iguais com outra grafia e nomeia o vazio", () => {
    expect(distribution(p, "institution").map((x) => [x.label, x.total])).toEqual([["Nubank", 800], ["Não informada", 200]]);
  });
  it("por liquidez segue do mais rápido ao não informado", () => {
    expect(distribution(p, "liquidity").map((x) => [x.key, x.total])).toEqual([["same_day", 600], ["d2", 200], ["unknown", 200]]);
  });
  it("as frações somam 1", () => {
    expect(distribution(p, "institution").reduce((s, x) => s + x.share, 0)).toBeCloseTo(1);
  });
  it("mais de 6 instituições: as menores viram Outras", () => {
    const many = Array.from({ length: 8 }, (_, i) => cdb({ institution: `Banco ${i}` }));
    const r = distribution(carteira(many.map((x, i) => [x, buy(x, 100 - i)])), "institution");
    expect(r).toHaveLength(6);
    expect(r.at(-1)).toMatchObject({ label: "Outras", total: 95 + 94 + 93 });
  });
});

describe("proventos", () => {
  const a = itsa();
  const b = cdb();
  const inc = (x: InvestmentAsset, date: string, amount: number, account: string | null) =>
    newInvestmentMovement({ asset_id: x.id, kind: "income", amount_cents: amount, date, account_id: account }, USER);
  const ms = [inc(a, "2026-11-28", 1800, CONTA), inc(a, "2026-11-10", 200, null), inc(a, "2025-11-28", 999, CONTA), inc(b, "2026-11-01", 5000, null)];

  it("contam em 12 meses e deixam de fora o rendimento que ficou dentro do CDB", () => {
    expect(dividendsSince([a, b], ms, "2025-12-04", HOJE)).toBe(2000);
  });
  it("por mês: 12 meses até o atual, com zero onde não houve", () => {
    const r = dividendMonths(a, ms, HOJE);
    expect(r).toHaveLength(12);
    expect(r[0]).toEqual({ month: "2026-01", total: 0 });
    expect(r[10]).toEqual({ month: "2026-11", total: 2000 });
    expect(r[11]).toEqual({ month: "2026-12", total: 0 });
  });
});
