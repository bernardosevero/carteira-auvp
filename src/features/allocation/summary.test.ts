import { describe, expect, it } from "vitest";
import { evaluatePortfolio } from "@/domain/allocation";
import { makeAsset, makeClass, makeInput, makeQuote, makeTagLimit } from "@/domain/test-helpers";
import {
  allocationWarnings,
  deviationStatus,
  summarizeTagGroups,
  summarizeTags,
  tagLimitStatus,
} from "./summary";

describe("deviationStatus", () => {
  it("highlights only beyond ±2 pp", () => {
    expect(deviationStatus(-0.021)).toBe("below");
    expect(deviationStatus(-0.02)).toBe("on_target");
    expect(deviationStatus(0.02)).toBe("on_target");
    expect(deviationStatus(0.05)).toBe("above");
  });
});

describe("summaries", () => {
  const stocks = makeClass({
    name: "Ações",
    target: 0.5,
    mode: "questionnaire",
    questionnaire: "stocks",
  });
  const fixed = makeClass({ name: "RF", target: 0.4 });
  const evaluation = evaluatePortfolio(
    makeInput({
      classes: [stocks, fixed],
      assets: [
        makeAsset({
          ticker: "IVVB11",
          classId: stocks.id,
          quantity: 1,
          tag: "S&P 500",
          exposure: "EUA",
          importedScore: 1,
        }),
        makeAsset({
          ticker: "VOO",
          classId: stocks.id,
          source: "US",
          quantity: 1,
          tag: "S&P 500",
          exposure: "EUA",
        }),
        makeAsset({
          ticker: "LCA",
          classId: fixed.id,
          source: "Manual",
          quoteId: null,
          manualValue: 100,
          tag: "Pós CDI",
        }),
        makeAsset({ ticker: "SEMTAG", classId: null, quantity: 1 }),
      ],
      quotes: {
        IVVB11: makeQuote("IVVB11", 300),
        VOO: makeQuote("VOO", 100, "USD"),
        SEMTAG: makeQuote("SEMTAG", 100),
      },
      usdBrl: 5,
    }),
  );

  it("sums value and share per tag, listing its assets by value", () => {
    const tags = summarizeTags(evaluation);
    expect(
      tags.map(({ assets, ...t }) => ({ ...t, tickers: assets.map((a) => a.asset.ticker) })),
    ).toEqual([
      {
        tag: "S&P 500",
        valueBRL: 800,
        pct: 0.8,
        groupPct: 800 / 900,
        count: 2,
        tickers: ["VOO", "IVVB11"],
      },
      { tag: "Pós CDI", valueBRL: 100, pct: 0.1, groupPct: 100 / 900, count: 1, tickers: ["LCA"] },
    ]);
  });

  it("groups exposures and tags, skipping empty groups", () => {
    const groups = summarizeTagGroups(evaluation);
    expect(groups.map((g) => g.key)).toEqual(["exposure", "tag"]);
    expect(groups[0].items).toMatchObject([
      { tag: "EUA", valueBRL: 800, pct: 0.8, groupPct: 1, count: 2 },
    ]);
  });

  it("collects the warnings", () => {
    const w = allocationWarnings(evaluation);
    expect(w.targetSum).toBeCloseTo(0.9);
    expect(w.incomplete.map((a) => a.asset.ticker)).toEqual(["VOO"]);
    expect(w.unverifiedCount).toBe(1);
    expect(w.withoutQuote).toEqual([]);
    expect(w.withoutClass.map((a) => a.asset.ticker)).toEqual(["SEMTAG"]);
  });
});

describe("tagLimitStatus", () => {
  const gold = { tag: "Ouro", valueBRL: 51, pct: 0.051, groupPct: 1, count: 1, assets: [] };
  const limits = [makeTagLimit("exposure", "Ouro", 0.05)];

  it("finds the limit by field and value and flags a share above it", () => {
    expect(tagLimitStatus(limits, "exposure", gold)).toEqual({ maxPct: 0.05, over: true });
    expect(tagLimitStatus(limits, "exposure", { ...gold, pct: 0.05 })).toEqual({
      maxPct: 0.05,
      over: false,
    });
  });

  it("is null without a limit for that field and value", () => {
    expect(tagLimitStatus(limits, "tag", gold)).toBeNull();
    expect(tagLimitStatus(limits, "exposure", { ...gold, tag: "China" })).toBeNull();
  });
});

describe("sector groups (#23)", () => {
  const stocks = makeClass({
    name: "Ações",
    target: 0.4,
    mode: "questionnaire",
    questionnaire: "stocks",
  });
  const fiis = makeClass({
    name: "FIIs",
    target: 0.4,
    mode: "questionnaire",
    questionnaire: "real_estate",
  });
  const other = makeClass({ name: "Outros", target: 0.2 });
  const asset = (ticker: string, classId: number, sector: string | null) =>
    makeAsset({ ticker, classId, quantity: 1, sector, importedScore: 1 });
  const evaluation = evaluatePortfolio(
    makeInput({
      classes: [stocks, fiis, other],
      assets: [
        asset("TAEE4", stocks.id, "Energia elétrica"),
        asset("CMIG4", stocks.id, "Energia elétrica"),
        asset("BBAS3", stocks.id, "Bancos"),
        asset("VOO", stocks.id, null),
        asset("HGLG11", fiis.id, "Logística"),
        asset("XPML11", fiis.id, "Shopping"),
        asset("ODD", other.id, "Logística"),
      ],
      quotes: {
        TAEE4: makeQuote("TAEE4", 100),
        CMIG4: makeQuote("CMIG4", 300),
        BBAS3: makeQuote("BBAS3", 100),
        VOO: makeQuote("VOO", 500),
        HGLG11: makeQuote("HGLG11", 300),
        XPML11: makeQuote("XPML11", 100),
        ODD: makeQuote("ODD", 100),
      },
    }),
  );
  const groups = summarizeTagGroups(evaluation);
  const group = (key: string) => groups.find((g) => g.key === key)!;

  it("splits sectors by the class questionnaire, in stocks, FIIs, other order", () => {
    expect(groups.map((g) => g.key)).toEqual([
      "sector_stocks",
      "sector_real_estate",
      "sector_other",
    ]);
    expect(group("sector_stocks").items.map((t) => t.tag)).toEqual(["Energia elétrica", "Bancos"]);
    expect(group("sector_real_estate").items.map((t) => t.tag)).toEqual(["Logística", "Shopping"]);
    expect(group("sector_other").items.map((t) => t.tag)).toEqual(["Logística"]);
  });

  it("keeps the share of the portfolio and adds the share within the side", () => {
    const energy = group("sector_stocks").items[0];
    expect(energy.valueBRL).toBe(400);
    expect(energy.pct).toBeCloseTo(400 / 1500);
    expect(energy.groupPct).toBeCloseTo(400 / 500); // VOO has no sector, so it is not part of the side
    expect(energy.assets.map((a) => a.asset.ticker)).toEqual(["CMIG4", "TAEE4"]);
    expect(group("sector_real_estate").items[0].groupPct).toBeCloseTo(0.75);
  });

  it("never lists a sector-side asset in another side", () => {
    const tickers = groups.flatMap((g) =>
      g.items.flatMap((t) => t.assets.map((a) => a.asset.ticker)),
    );
    expect(new Set(tickers).size).toBe(tickers.length);
  });
});
