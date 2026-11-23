import { describe, expect, it } from "vitest";
import { evaluatePortfolio } from "@/domain/allocation";
import { makeAsset, makeClass, makeInput, makeQuote } from "@/domain/test-helpers";
import type { Asset } from "@/domain/types";
import {
  groupByMaturity,
  investedAmount,
  projectAtMaturity,
  todayInSaoPaulo,
} from "./fixed-income";

const today = "2026-11-03";
const fixed = makeClass({ name: "Renda Fixa", target: 1 });
const bond = (ticker: string, manualValue: number, extra: Partial<Asset>) =>
  makeAsset({
    ticker,
    classId: fixed.id,
    source: "Manual",
    quoteId: null,
    quantity: 1,
    manualValue,
    ...extra,
  });

const evaluation = evaluatePortfolio(
  makeInput({
    classes: [fixed],
    assets: [
      // Worked example of the PR: 10.000 today, 12% a.a., 365 days → 11.200 gross;
      // applied 9.500 on 2026-05-07 (545 days to maturity → 17,5%): IR 0,175 × 1.700 = 297,50 → 10.902,50 net.
      bond("CDB-PRE", 10_000, {
        indexer: "pre",
        rate: 0.12,
        maturityDate: "2027-11-03",
        purchaseDate: "2026-05-07",
        averagePrice: 9_500,
        taxExempt: false,
      }),
      bond("LCA-PRE", 5_000, {
        indexer: "pre",
        rate: 0.1,
        maturityDate: "2028-11-02",
        purchaseDate: "2025-11-03",
        averagePrice: 4_500,
        taxExempt: true,
      }),
      bond("LCI-IPCA", 3_000, {
        indexer: "ipca",
        rate: 0.06,
        maturityDate: "2032-01-01",
        taxExempt: true,
      }),
      bond("VENCIDO", 1_000, { indexer: "pre", rate: 0.1, maturityDate: "2026-10-01" }),
      makeAsset({ ticker: "AUPO11", classId: fixed.id, quantity: 10 }),
    ],
    quotes: { AUPO11: makeQuote("AUPO11", 100) },
  }),
);
const byTicker = (t: string) => evaluation.assets.find((a) => a.asset.ticker === t)!;

describe("projectAtMaturity", () => {
  it("prefixed, taxed: 11.200 gross and 10.902,50 net (hand-computed)", () => {
    const p = projectAtMaturity(byTicker("CDB-PRE"), today)!;
    expect(p.gross).toBeCloseTo(11_200, 6);
    expect(p.net).toBeCloseTo(10_902.5, 6);
  });

  it("prefixed, exempt: net = gross", () => {
    const p = projectAtMaturity(byTicker("LCA-PRE"), today)!;
    expect(p.net).toBe(p.gross);
  });

  it("post-fixed bonds have no projection; matured ones keep their value", () => {
    expect(projectAtMaturity(byTicker("LCI-IPCA"), today)).toBeNull();
    expect(projectAtMaturity(byTicker("VENCIDO"), today)).toEqual({ gross: 1_000, net: null });
  });
});

describe("groupByMaturity", () => {
  it("groups by bucket, nearest first, with subtotals and share of the class", () => {
    const fixedValue = evaluation.classes[0].valueBRL; // 10.000 + 5.000 + 3.000 + 1.000 + 1.000 = 20.000
    const groups = groupByMaturity(
      evaluation.assets.filter((a) => a.assetClass?.id === fixed.id),
      fixedValue,
      today,
    );
    expect(
      groups.map((g) => [g.label, g.assets.map((a) => a.asset.ticker), g.valueBRL, g.pct]),
    ).toEqual([
      ["Vencido", ["VENCIDO"], 1_000, 0.05],
      ["Até 1 ano", ["CDB-PRE"], 10_000, 0.5],
      ["1–3 anos", ["LCA-PRE"], 5_000, 0.25],
      ["Mais de 5 anos", ["LCI-IPCA"], 3_000, 0.15],
      ["Sem vencimento", ["AUPO11"], 1_000, 0.05],
    ]);
  });

  it("no maturity at all → no grouping", () => {
    expect(groupByMaturity([byTicker("AUPO11")], 1_000, today)).toEqual([]);
  });
});

describe("helpers", () => {
  it("investedAmount: Manual uses the applied value, others the cost basis", () => {
    expect(investedAmount(byTicker("CDB-PRE").asset)).toBe(9_500);
    expect(investedAmount({ ...byTicker("AUPO11").asset, averagePrice: 98 })).toBe(980);
    expect(investedAmount(byTicker("AUPO11").asset)).toBeNull();
  });

  it("todayInSaoPaulo uses Brazil's date, not UTC", () => {
    expect(todayInSaoPaulo(new Date("2026-11-04T02:00:00Z"))).toBe("2026-11-03");
  });
});
