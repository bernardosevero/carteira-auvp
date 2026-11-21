import { describe, expect, it } from "vitest";
import { evaluatePortfolio } from "./allocation";
import { makeAsset, makeClass, makeInput, makeQuote } from "./test-helpers";

describe("evaluatePortfolio", () => {
  const stocks = makeClass({
    name: "Ações",
    target: 0.6,
    mode: "questionnaire",
    questionnaire: "stocks",
  });
  const fixed = makeClass({ name: "Renda Fixa", target: 0.4 });

  const itsa = makeAsset({ ticker: "ITSA4", classId: stocks.id, quantity: 100, importedScore: 9 });
  const mglu = makeAsset({ ticker: "BBDC4", classId: stocks.id, quantity: 10, importedScore: -3 });
  const voo = makeAsset({
    ticker: "VOO",
    classId: stocks.id,
    source: "US",
    currency: "USD",
    quantity: 0.5,
  });
  const lca = makeAsset({
    ticker: "LCA",
    classId: fixed.id,
    source: "Manual",
    quoteId: null,
    manualValue: 1000,
    manualWeight: 0,
    acceptsContribution: false,
  });
  const aupo = makeAsset({ ticker: "AUPO11", classId: fixed.id, quantity: 10, manualWeight: 100 });

  const input = makeInput({
    classes: [fixed, stocks],
    assets: [itsa, mglu, voo, lca, aupo],
    answersByAsset: { [voo.id]: [...Array(8).fill("yes"), ...Array(3).fill("no")] },
    quotes: {
      ITSA4: makeQuote("ITSA4", 10),
      BBDC4: makeQuote("BBDC4", 5),
      VOO: makeQuote("VOO", 100, "USD"),
      AUPO11: makeQuote("AUPO11", 100),
    },
    usdBrl: 5,
  });
  const result = evaluatePortfolio(input);
  const byTicker = Object.fromEntries(result.assets.map((a) => [a.asset.ticker, a]));

  it("values assets in BRL (USD converted, Manual uses manualValue)", () => {
    expect(byTicker.ITSA4.valueBRL).toBe(1000);
    expect(byTicker.VOO.priceBRL).toBe(500);
    expect(byTicker.VOO.valueBRL).toBe(250);
    expect(byTicker.LCA.priceBRL).toBeNull();
    expect(byTicker.LCA.valueBRL).toBe(1000);
    expect(result.totalValue).toBe(1000 + 50 + 250 + 1000 + 1000);
  });

  it("computes scores and effective weights", () => {
    expect(byTicker.ITSA4).toMatchObject({
      score: 9,
      scoreOrigin: "imported",
      weight: 9,
      eligible: true,
    });
    expect(byTicker.BBDC4).toMatchObject({ score: -3, weight: 0, eligible: false });
    expect(byTicker.VOO).toMatchObject({ score: 5, scoreOrigin: "answers", missing: 0, weight: 5 });
    expect(byTicker.LCA).toMatchObject({
      score: null,
      scoreOrigin: null,
      weight: 0,
      eligible: false,
    });
    expect(byTicker.AUPO11).toMatchObject({ weight: 100, eligible: true });
  });

  it("computes ideal %, current % and deviation", () => {
    expect(byTicker.ITSA4.idealPctOfClass).toBeCloseTo(9 / 14);
    expect(byTicker.ITSA4.idealPctOfPortfolio).toBeCloseTo(0.6 * (9 / 14));
    expect(byTicker.ITSA4.currentPct).toBeCloseTo(1000 / 3300);
    expect(byTicker.ITSA4.deviation).toBeCloseTo(1000 / 3300 - 0.6 * (9 / 14));
    expect(byTicker.AUPO11.idealPctOfPortfolio).toBeCloseTo(0.4);
  });

  it("aggregates classes in sortOrder", () => {
    expect(result.classes.map((c) => c.assetClass.name)).toEqual(["Ações", "Renda Fixa"]);
    const [s, f] = result.classes;
    expect(s).toMatchObject({ valueBRL: 1300, weightSum: 14, eligibleCount: 2 });
    expect(s.currentPct).toBeCloseTo(1300 / 3300);
    expect(s.deviation).toBeCloseTo(1300 / 3300 - 0.6);
    expect(f).toMatchObject({ valueBRL: 2000, weightSum: 100, eligibleCount: 1 });
  });

  it("ignores weight when the asset does not accept contributions", () => {
    const blocked = makeAsset({
      ticker: "X",
      classId: stocks.id,
      importedScore: 8,
      acceptsContribution: false,
    });
    const r = evaluatePortfolio(makeInput({ classes: [stocks], assets: [blocked] }));
    expect(r.assets[0]).toMatchObject({ score: 8, weight: 0, eligible: false });
  });

  it("handles missing class, quote and exchange rate", () => {
    const orphan = makeAsset({ ticker: "ORF", classId: null });
    const usd = makeAsset({
      ticker: "VEA",
      classId: stocks.id,
      source: "US",
      currency: "USD",
      quantity: 1,
    });
    const r = evaluatePortfolio(
      makeInput({
        classes: [stocks],
        assets: [orphan, usd],
        quotes: { VEA: makeQuote("VEA", 10, "USD") },
        usdBrl: null,
      }),
    );
    expect(r.assets[0]).toMatchObject({
      assetClass: null,
      weight: 0,
      valueBRL: null,
      scoreOrigin: null,
    });
    expect(r.assets[1]).toMatchObject({
      priceBRL: null,
      valueBRL: null,
      scoreOrigin: "incomplete",
      missing: 11,
    });
    expect(r.totalValue).toBe(0);
  });
});
