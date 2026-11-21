import { describe, expect, it } from "vitest";
import { makeAsset, makeQuote } from "@/domain/test-helpers";
import { applyPurchase, registerAssetOptions } from "./register-calc";

describe("applyPurchase", () => {
  it("adds the quantity and recomputes the weighted average price", () => {
    const itsa = makeAsset({ ticker: "ITSA4", classId: 1, quantity: 150, averagePrice: 9.8 });
    const r = applyPurchase(itsa, 26, 13.39);
    expect(r.quantity).toBe(176);
    expect(r.averagePrice).toBeCloseTo((150 * 9.8 + 26 * 13.39) / 176, 6);
    expect(r.manualValue).toBeNull();
  });

  it("uses the price paid when the position was zero", () => {
    const empty = makeAsset({ ticker: "EGIE3", classId: 1, quantity: 0, averagePrice: null });
    expect(applyPurchase(empty, 10, 40.5)).toEqual({
      quantity: 10,
      averagePrice: 40.5,
      manualValue: null,
    });
    const zeroWithOldAverage = makeAsset({
      ticker: "X",
      classId: 1,
      quantity: 0,
      averagePrice: 99,
    });
    expect(applyPurchase(zeroWithOldAverage, 2, 10).averagePrice).toBe(10);
  });

  it("keeps fractional quantities (US, Crypto)", () => {
    const voo = makeAsset({
      ticker: "VOO",
      classId: 1,
      source: "US",
      quantity: 1.20316122,
      averagePrice: 512.5,
    });
    const r = applyPurchase(voo, 0.082727, 698.58);
    expect(r.quantity).toBe(1.28588822);
    expect(r.averagePrice).toBeCloseTo((1.20316122 * 512.5 + 0.082727 * 698.58) / 1.28588822, 5);
  });

  it("adds the value to manualValue for Manual assets", () => {
    const lca = makeAsset({
      ticker: "LCA",
      classId: 1,
      source: "Manual",
      quoteId: null,
      quantity: 1,
      averagePrice: 1000,
      manualValue: 1075.4,
    });
    expect(applyPurchase(lca, 500, 1)).toEqual({
      quantity: 1,
      averagePrice: 1000,
      manualValue: 1575.4,
    });
  });

  it("rejects non-positive quantity or price", () => {
    const a = makeAsset({ ticker: "A", classId: 1, quantity: 1, averagePrice: 1 });
    expect(() => applyPurchase(a, 0, 1)).toThrow();
    expect(() => applyPurchase(a, 1, -1)).toThrow();
  });
});

describe("registerAssetOptions", () => {
  it("prices each asset in its own currency", () => {
    const options = registerAssetOptions({
      assets: [
        makeAsset({ ticker: "VOO", classId: 1, source: "US", currency: "USD" }),
        makeAsset({ ticker: "ITSA4", classId: 1 }),
        makeAsset({ ticker: "LCA", classId: 1, source: "Manual", quoteId: null }),
        makeAsset({ ticker: "SEMCOT", classId: 1 }),
      ],
      quotes: { VOO: makeQuote("VOO", 698.58, "USD"), ITSA4: makeQuote("ITSA4", 13.39) },
      usdBrl: 5,
    });
    expect(options.map((o) => [o.ticker, o.unitPrice])).toEqual([
      ["ITSA4", 13.39],
      ["LCA", 1],
      ["SEMCOT", null],
      ["VOO", 698.58],
    ]);
  });
});
