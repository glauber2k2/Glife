import { describe, expect, it } from "vitest";

import {
  applyInvestmentAssetPatch,
  dividendMonths,
  dividendsSince,
  distribution,
  fixedIncomeFacts,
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
  it("por liquidez junta em três prazos, do mais rápido ao não informado", () => {
    expect(distribution(p, "liquidity").map((x) => [x.label, x.total])).toEqual([["Em até 1 dia", 600], ["Em até 2 dias", 200], ["Não informada", 200]]);
  });
  it("por classe vem da maior para a menor", () => {
    const q = carteira([[a, buy(a, 100)], [c, buy(c, 900, 90_000_000)]]);
    expect(distribution(q, "class").map((x) => [x.label, x.total])).toEqual([["Ações", 900], ["Renda fixa", 100]]);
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

describe("tipo, garantia e imposto da renda fixa", () => {
  const aporte = (a: InvestmentAsset, date: string) => newInvestmentMovement({ asset_id: a.id, kind: "contribution", amount_cents: 1000, quantity: null, date }, USER);
  const facts = (extra: object, ...dates: string[]) => {
    const a = cdb(extra);
    return fixedIncomeFacts(a, dates.map((d) => aporte(a, d)), HOJE);
  };

  it("CDB: tipo pelo nome e pela taxa, FGC e imposto pela idade do aporte", () => {
    expect(facts({ name: "CDB Nubank", rate_label: "120% do CDI" }, "2025-11-12")).toEqual({ type: "CDB pós-fixado", guarantee: "FGC até R$ 250 mil", tax: "Regressivo · hoje 17,5%" });
    expect(facts({ name: "cdb Inter", rate_label: "12% ao ano" }, "2026-12-01")).toMatchObject({ type: "CDB prefixado", tax: "Regressivo · hoje 22,5%" });
    expect(facts({ name: "CDB", rate_label: "IPCA + 6%" }, "2024-01-01")).toMatchObject({ type: "CDB de inflação", tax: "Regressivo · hoje 15%" });
    expect(facts({ name: "CDB", rate_label: null }, "2026-05-01")).toMatchObject({ type: "CDB", tax: "Regressivo · hoje 20%" });
  });

  it("aportes de idades diferentes mostram a faixa", () => {
    expect(facts({}, "2025-11-12", "2026-12-01").tax).toBe("Regressivo · 17,5% a 22,5%");
  });

  it("LCI e LCA são isentas", () => {
    expect(facts({ name: "LCA Banco do Brasil" }, "2026-01-01")).toEqual({ type: "LCA", guarantee: "FGC até R$ 250 mil", tax: "Isento" });
  });

  it("Tesouro: garantia do Tesouro Nacional", () => {
    expect(facts({ name: "Tesouro Selic 2029", kind: "treasury" }, "2024-01-01")).toEqual({ type: "Tesouro Selic", guarantee: "Tesouro Nacional", tax: "Regressivo · hoje 15%" });
  });

  it("sem reconhecer o papel ou sem aporte, não inventa", () => {
    expect(facts({ name: "Debênture Vale" }, "2026-01-01")).toEqual({ type: null, guarantee: null, tax: null });
    expect(facts({ name: "CDB" }).tax).toBeNull();
    expect(facts({ name: "CDB", kind: "funds" }, "2026-01-01")).toEqual({ type: null, guarantee: null, tax: null });
  });
});
