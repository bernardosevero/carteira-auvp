import { describe, expect, it } from "vitest";
import { evaluatePortfolio } from "./allocation";
import { calculateContribution } from "./contribution";
import { makeAsset, makeClass, makeInput, makeQuote, makeTagLimit } from "./test-helpers";
import type { PortfolioInput, TagLimit } from "./types";

const run = (input: PortfolioInput, amount: number, limits: TagLimit[] = []) =>
  calculateContribution(evaluatePortfolio(input), amount, limits);
const codes = (issues: { code: string }[]) => issues.map((i) => i.code);

describe("calculateContribution — blocks", () => {
  it("blocks an incomplete questionnaire asset and targets that do not sum to 100%", () => {
    const stocks = makeClass({
      name: "Ações",
      target: 0.5,
      mode: "questionnaire",
      questionnaire: "stocks",
    });
    const fixed = makeClass({ name: "RF", target: 0.4 });
    const saud = makeAsset({ ticker: "SAUD3", classId: stocks.id, quantity: 10 });
    const r = run(
      makeInput({
        classes: [stocks, fixed],
        assets: [saud],
        answersByAsset: { [saud.id]: ["yes", "no"] },
        quotes: { SAUD3: makeQuote("SAUD3", 10) },
      }),
      1000,
    );
    expect(codes(r.errors)).toEqual(["invalid_targets", "incomplete_questionnaire"]);
    expect(r.errors[0].message).toContain("90%");
    expect(r.errors[1]).toMatchObject({
      message: "SAUD3: faltam 9 respostas",
      assetId: saud.id,
      ticker: "SAUD3",
    });
    expect(r.purchases).toEqual([]);
  });

  it("blocks an eligible asset without a quote", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const a = makeAsset({ ticker: "WEGE3", classId: c.id, manualWeight: 1 });
    const r = run(makeInput({ classes: [c], assets: [a] }), 100);
    expect(r.errors).toEqual([
      { code: "missing_quote", message: "WEGE3: sem cotação", assetId: a.id, ticker: "WEGE3" },
    ]);
  });

  it("blocks amount ≤ 0 and assets without a class", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const orphan = makeAsset({ ticker: "ORF", classId: null });
    const r = run(makeInput({ classes: [c], assets: [orphan] }), 0);
    expect(codes(r.errors)).toEqual(["invalid_amount", "missing_class"]);
  });
});

describe("calculateContribution — spreadsheet scenario", () => {
  const rf = makeClass({ name: "Renda Fixa", target: 0.29 });
  const br = makeClass({
    name: "Ações Nacionais",
    target: 0.5,
    mode: "questionnaire",
    questionnaire: "stocks",
  });
  const int = makeClass({ name: "Ações Internacionais", target: 0.21 });
  const aupo = makeAsset({ ticker: "AUPO11", classId: rf.id, quantity: 30, manualWeight: 100 });
  const lca = makeAsset({
    ticker: "LCA-DEMO",
    classId: rf.id,
    source: "Manual",
    quoteId: null,
    manualValue: 1000,
    manualWeight: 0,
    acceptsContribution: false,
  });
  const itsa = makeAsset({
    ticker: "ITSA4",
    classId: br.id,
    quantity: 1500 / 13.41,
    importedScore: 9,
  });
  const mglu = makeAsset({ ticker: "BBDC4", classId: br.id, quantity: 10, importedScore: 0 });
  const voo = makeAsset({
    ticker: "VOO",
    classId: int.id,
    source: "US",
    currency: "USD",
    quantity: 1,
    manualWeight: 5,
  });
  const input = makeInput({
    classes: [rf, br, int],
    assets: [aupo, lca, itsa, mglu, voo],
    quotes: {
      AUPO11: makeQuote("AUPO11", 100),
      ITSA4: makeQuote("ITSA4", 13.41),
      BBDC4: makeQuote("BBDC4", 5),
      VOO: makeQuote("VOO", 100, "USD"),
    },
    usdBrl: 5,
  });
  const r = run(input, 2000);
  const bought = Object.fromEntries(r.purchases.map((p) => [p.ticker, p]));

  it("only buys eligible assets below target", () => {
    expect(r.errors).toEqual([]);
    expect(Object.keys(bought).sort()).toEqual(["ITSA4", "VOO"]);
  });

  it("buys whole B3 shares and fractional US units (6 decimals)", () => {
    expect(Number.isInteger(bought.ITSA4.quantity)).toBe(true);
    expect(bought.ITSA4.value).toBeCloseTo(bought.ITSA4.quantity * 13.41);
    expect(Math.round(bought.VOO.quantity * 1e6) / 1e6).toBe(bought.VOO.quantity);
    expect(bought.VOO.priceBRL).toBe(500);
  });

  it("invests everything but a leftover smaller than the cheapest B3 share", () => {
    expect(r.invested + r.leftover).toBeCloseTo(2000, 6);
    expect(r.leftover).toBeLessThan(13.41);
    expect(r.leftover).toBeLessThan(0.01);
  });

  it("orders purchases by value and reports % before/after/ideal", () => {
    expect(r.purchases.map((p) => p.value)).toEqual(
      [...r.purchases.map((p) => p.value)].sort((a, b) => b - a),
    );
    const total = 3000 + 1000 + 1500 + 50 + 500;
    expect(bought.ITSA4.pctBefore).toBeCloseTo(1500 / total);
    expect(bought.ITSA4.pctAfter).toBeCloseTo((1500 + bought.ITSA4.value) / (total + r.invested));
    expect(bought.ITSA4.idealPct).toBeCloseTo(0.5);
  });

  it("warns about unverified scores", () => {
    expect(r.warnings).toEqual([
      { code: "unverified_score", message: "2 ativos com nota não verificada (nota importada)" },
    ]);
  });
});

describe("calculateContribution — edge cases", () => {
  it("does not buy a share that does not fit: leftover is the whole amount", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const a = makeAsset({ ticker: "CARO3", classId: c.id, manualWeight: 1 });
    const r = run(
      makeInput({ classes: [c], assets: [a], quotes: { CARO3: makeQuote("CARO3", 500) } }),
      300,
    );
    expect(r.errors).toEqual([]);
    expect(r.purchases).toEqual([]);
    expect(r.invested).toBe(0);
    expect(r.leftover).toBe(300);
  });

  it("warns when a class with a target has no eligible asset", () => {
    const a = makeClass({ name: "Ações", target: 0.5 });
    const b = makeClass({ name: "Cripto", target: 0.5 });
    const x = makeAsset({ ticker: "X", classId: a.id, manualWeight: 1 });
    const y = makeAsset({
      ticker: "Y",
      classId: b.id,
      manualWeight: 1,
      acceptsContribution: false,
    });
    const r = run(
      makeInput({
        classes: [a, b],
        assets: [x, y],
        quotes: { X: makeQuote("X", 1), Y: makeQuote("Y", 1) },
      }),
      100,
    );
    expect(r.warnings).toContainEqual({
      code: "class_without_eligible",
      message: "Cripto tem meta mas nenhum ativo recebe aporte",
    });
    expect(r.purchases.map((p) => p.ticker)).toEqual(["X"]);
  });

  it("an imported score enters the calculation with an unverified warning", () => {
    const c = makeClass({
      name: "Ações",
      target: 1,
      mode: "questionnaire",
      questionnaire: "stocks",
    });
    const a = makeAsset({ ticker: "ITSA4", classId: c.id, importedScore: 11 });
    const r = run(
      makeInput({ classes: [c], assets: [a], quotes: { ITSA4: makeQuote("ITSA4", 10) } }),
      100,
    );
    expect(r.errors).toEqual([]);
    expect(r.purchases).toMatchObject([{ ticker: "ITSA4", quantity: 10, value: 100 }]);
    expect(r.leftover).toBe(0);
    expect(codes(r.warnings)).toEqual(["unverified_score"]);
    expect(r.warnings[0].message).toBe("1 ativo com nota não verificada (nota importada)");
  });

  it("warns when nothing is below target", () => {
    const c = makeClass({ name: "Única", target: 0.5 });
    const d = makeClass({ name: "Outra", target: 0.5 });
    const a = makeAsset({ ticker: "A", classId: c.id, quantity: 1000, manualWeight: 1 });
    const b = makeAsset({
      ticker: "B",
      classId: d.id,
      quantity: 1000,
      manualWeight: 1,
      acceptsContribution: false,
    });
    const r = run(
      makeInput({
        classes: [c, d],
        assets: [a, b],
        quotes: { A: makeQuote("A", 10), B: makeQuote("B", 1) },
      }),
      10,
    );
    expect(codes(r.warnings)).toContain("no_deficit");
    expect(r.purchases).toEqual([]);
    expect(r.leftover).toBe(10);
  });

  it("spends the rounding leftover on the largest remaining deficit that fits", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const big = makeAsset({ ticker: "BIG3", classId: c.id, manualWeight: 1 });
    const small = makeAsset({ ticker: "SMA3", classId: c.id, manualWeight: 1 });
    // Deficits 50/50; 50/30 = 1 share BIG3 (20 left), 50/7 = 7 shares SMA3 (1 left).
    // Leftover 21: BIG3 (largest deficit) does not fit, so SMA3 gets 1 more share
    // (its deficit is then covered) and 14 is left over.
    const r = run(
      makeInput({
        classes: [c],
        assets: [big, small],
        quotes: { BIG3: makeQuote("BIG3", 30), SMA3: makeQuote("SMA3", 7) },
      }),
      100,
    );
    const bought = Object.fromEntries(r.purchases.map((p) => [p.ticker, p.quantity]));
    expect(bought).toEqual({ BIG3: 1, SMA3: 8 });
    expect(r.leftover).toBeCloseTo(14);
  });

  it("gives the extra share to the largest remaining deficit first", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const a = makeAsset({ ticker: "AAA3", classId: c.id, manualWeight: 3 });
    const b = makeAsset({ ticker: "BBB3", classId: c.id, manualWeight: 1 });
    // Deficits 75/25 for 100: 7 × 10 (5 left), 2 × 10 (5 left); leftover 10 → AAA3 (tie broken by order).
    const r = run(
      makeInput({
        classes: [c],
        assets: [a, b],
        quotes: { AAA3: makeQuote("AAA3", 10), BBB3: makeQuote("BBB3", 10) },
      }),
      100,
    );
    const bought = Object.fromEntries(r.purchases.map((p) => [p.ticker, p.quantity]));
    expect(bought).toEqual({ AAA3: 8, BBB3: 2 });
    expect(r.leftover).toBeCloseTo(0);
  });

  it("buys investment funds in fractional shares at the cota", () => {
    const c = makeClass({ name: "RF", target: 1 });
    const fund = makeAsset({ ticker: "FUNDO", classId: c.id, source: "Fund", manualWeight: 1 });
    const quotes = { FUNDO: makeQuote("FUNDO", 1.25) };
    const r = run(makeInput({ classes: [c], assets: [fund], quotes }), 500.01);
    expect(r.purchases).toMatchObject([{ ticker: "FUNDO", priceBRL: 1.25, quantity: 400.008 }]);
  });

  it("buys Manual-source assets by value (price 1, cents)", () => {
    const c = makeClass({ name: "RF", target: 1 });
    const cdb = makeAsset({
      ticker: "CDB",
      classId: c.id,
      source: "Manual",
      quoteId: null,
      manualValue: 0,
      manualWeight: 1,
    });
    const r = run(makeInput({ classes: [c], assets: [cdb] }), 123.456);
    expect(r.purchases).toMatchObject([{ ticker: "CDB", priceBRL: 1, quantity: 123.45 }]);
    expect(r.leftover).toBeCloseTo(0.006);
  });
});

describe("calculateContribution — tag limits", () => {
  // Total R$ 1.000 before the contribution: Ações Internacionais 40% (target 50%),
  // Renda Fixa 60% (target 50%), so the whole R$ 100 goes to Ações Internacionais.
  const intl = makeClass({ name: "Ações Internacionais", target: 0.5 });
  const fixed = makeClass({ name: "Renda Fixa", target: 0.5 });
  const treasury = makeAsset({
    ticker: "TESOURO",
    classId: fixed.id,
    source: "Manual",
    quoteId: null,
    manualValue: 600,
    manualWeight: 1,
  });
  const gold = makeTagLimit("exposure", "Ouro", 0.05);
  const portfolio = (
    goldValue: number,
    others: { ticker: string; value: number; weight?: number }[],
  ) => {
    const iau = makeAsset({
      ticker: "IAU",
      classId: intl.id,
      source: "US",
      currency: "USD",
      quantity: goldValue,
      manualWeight: 1,
      exposure: "Ouro",
    });
    const rest = others.map((o) =>
      makeAsset({
        ticker: o.ticker,
        classId: intl.id,
        source: "US",
        currency: "USD",
        quantity: o.value,
        manualWeight: o.weight ?? 1,
      }),
    );
    const assets = [iau, ...rest, treasury];
    const quotes = Object.fromEntries(
      [iau, ...rest].map((a) => [a.ticker, makeQuote(a.ticker, 1, "USD")]),
    );
    return makeInput({ classes: [intl, fixed], assets, quotes, usdBrl: 1 });
  };
  const bought = (r: ReturnType<typeof run>) =>
    Object.fromEntries(r.purchases.map((p) => [p.ticker, p.value]));

  it("Ouro already above 5%: IAU is not bought, the class money goes to VOO, with a warning", () => {
    const input = portfolio(70, [{ ticker: "VOO", value: 330 }]);
    // Without the limit IAU (below its 27,5% share) takes everything.
    expect(bought(run(input, 100))).toEqual({ IAU: expect.closeTo(100, 6) });

    const r = run(input, 100, [gold]);
    expect(r.errors).toEqual([]);
    expect(bought(r)).toEqual({ VOO: expect.closeTo(100, 6) });
    expect(r.warnings).toContainEqual({
      code: "tag_over_limit",
      message: "Ouro está em 7%, limite 5%",
    });
    expect(r.leftover).toBeCloseTo(0, 6);
  });

  it("IAU just below 5%: the purchase stops at the cap and the rest goes to the class", () => {
    // R$ 200 is exactly what Ações Internacionais is missing (50% × 1.200 − 400).
    const r = run(portfolio(40, [{ ticker: "VOO", value: 360 }]), 200, [gold]);
    // Room: 5% × 1.200 − 40 = 20.
    expect(bought(r)).toEqual({ IAU: expect.closeTo(20, 6), VOO: expect.closeTo(180, 6) });
    expect((40 + bought(r).IAU) / (1000 + r.invested)).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(r.warnings).toContainEqual({
      code: "tag_limit_reached",
      message: "Ouro chegou ao limite de 5%: compra reduzida",
    });
  });

  it("buys only whole B3 shares that fit under the cap", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const gold11 = makeAsset({
      ticker: "GOLD11",
      classId: c.id,
      quantity: 4,
      manualWeight: 1,
      exposure: "Ouro",
    });
    const ivvb = makeAsset({ ticker: "IVVB11", classId: c.id, quantity: 96, manualWeight: 9 });
    const quotes = { GOLD11: makeQuote("GOLD11", 10), IVVB11: makeQuote("IVVB11", 10) };
    // Total 1.000 + 100: room 5% × 1.100 − 40 = 15 → one share of 10, not two.
    const r = run(makeInput({ classes: [c], assets: [gold11, ivvb], quotes }), 100, [gold]);
    const quantity = Object.fromEntries(r.purchases.map((p) => [p.ticker, p.quantity]));
    expect(quantity).toEqual({ GOLD11: 1, IVVB11: 9 });
    expect(r.leftover).toBeCloseTo(0, 6);
  });

  it("with no other asset in the class, what does not fit stays as leftover with a warning", () => {
    // VOO (weight 0) does not receive contributions, so IAU is the only eligible asset.
    const r = run(portfolio(40, [{ ticker: "VOO", value: 360, weight: 0 }]), 100, [gold]);
    // The cap applies to the portfolio after the contribution: 40 + x ≤ 5% × (1.000 + x).
    const x = (0.05 * 1000 - 40) / 0.95;
    expect(bought(r).IAU).toBeCloseTo(x, 4);
    expect((40 + r.invested) / (1000 + r.invested)).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(r.leftover).toBeCloseTo(100 - x, 4);
    expect(codes(r.warnings)).toContain("tag_limit_leftover");
    expect(r.warnings.find((w) => w.code === "tag_limit_leftover")!.message).toMatch(
      /^R\$\s89,47 não couberam/,
    );
  });

  it("an asset in two capped tags respects the stricter one", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const a = makeAsset({
      ticker: "AAA3",
      classId: c.id,
      manualWeight: 1,
      sector: "Bancos",
      tag: "Dividendos",
    });
    const b = makeAsset({ ticker: "BBB3", classId: c.id, manualWeight: 1 });
    const quotes = { AAA3: makeQuote("AAA3", 1), BBB3: makeQuote("BBB3", 1) };
    const limits = [makeTagLimit("sector", "Bancos", 0.3), makeTagLimit("tag", "Dividendos", 0.1)];
    const r = run(makeInput({ classes: [c], assets: [a, b], quotes }), 100, limits);
    expect(Object.fromEntries(r.purchases.map((p) => [p.ticker, p.quantity]))).toEqual({
      AAA3: 10,
      BBB3: 90,
    });
  });

  it("a limit with no matching asset changes nothing", () => {
    const input = portfolio(40, [{ ticker: "VOO", value: 360 }]);
    expect(run(input, 100, [makeTagLimit("exposure", "China", 0.01)])).toEqual(run(input, 100));
  });
});

describe("calculateContribution — minimum purchase", () => {
  /**
   * Class A (target 50%, empty, minimum `min`) with the given assets, priced at R$ 1
   * (fractional), next to a class holding R$ 10.000 — so every A deficit is far
   * larger than the amount and the split is proportional to the weights.
   */
  function portfolio(
    min: number | null,
    assets: { ticker: string; weight: number; minPurchase?: number | null; b3Price?: number }[],
  ) {
    const a = makeClass({ name: "A", target: 0.5, minPurchase: min });
    const full = makeClass({ name: "Cheia", target: 0.5 });
    const held = makeAsset({
      ticker: "HELD",
      classId: full.id,
      source: "Crypto",
      quantity: 10_000,
      manualWeight: 1,
    });
    const members = assets.map(({ ticker, weight, minPurchase = null, b3Price }) =>
      makeAsset({
        ticker,
        classId: a.id,
        source: b3Price ? "B3" : "Crypto",
        manualWeight: weight,
        minPurchase,
      }),
    );
    const quotes = Object.fromEntries([
      ["HELD", makeQuote("HELD", 1)],
      ...assets.map(({ ticker, b3Price }) => [ticker, makeQuote(ticker, b3Price ?? 1)]),
    ]);
    return makeInput({ classes: [a, full], assets: [...members, held], quotes });
  }
  const values = (r: ReturnType<typeof run>) =>
    Object.fromEntries(r.purchases.map((p) => [p.ticker, Math.round(p.value * 100) / 100]));

  it("skips a purchase below the class minimum and gives its money to the rest of the class", () => {
    const input = portfolio(100, [
      { ticker: "X", weight: 6 },
      { ticker: "Y", weight: 3 },
      { ticker: "Z", weight: 1 },
    ]);
    // Without the minimum: X 300, Y 150, Z 50.
    expect(
      values(
        run(
          portfolio(null, [
            { ticker: "X", weight: 6 },
            { ticker: "Y", weight: 3 },
            { ticker: "Z", weight: 1 },
          ]),
          500,
        ),
      ),
    ).toEqual({ X: 300, Y: 150, Z: 50 });
    const r = run(input, 500);
    expect(values(r)).toEqual({ X: 333.33, Y: 166.67 });
    expect(r.invested + r.leftover).toBeCloseTo(500, 6);
    expect(r.leftover).toBeLessThan(0.01);
    expect(r.warnings).toContainEqual({
      code: "below_min_purchase",
      message: "1 ativo abaixo do mínimo de compra ficou para o próximo aporte: Z",
    });
  });

  it("sends the money to other classes when nothing else in the class can take it", () => {
    const a = makeClass({ name: "A", target: 0.25, minPurchase: 100 });
    const b = makeClass({ name: "B", target: 0.25 });
    const full = makeClass({ name: "Cheia", target: 0.5 });
    const a1 = makeAsset({
      ticker: "A1",
      classId: a.id,
      source: "Crypto",
      quantity: 2500,
      manualWeight: 1,
    });
    const b1 = makeAsset({ ticker: "B1", classId: b.id, source: "Crypto", manualWeight: 1 });
    const held = makeAsset({
      ticker: "HELD",
      classId: full.id,
      source: "Crypto",
      quantity: 7500,
      manualWeight: 1,
    });
    const quotes = Object.fromEntries(["A1", "B1", "HELD"].map((t) => [t, makeQuote(t, 1)]));
    // A misses R$ 75 after the contribution, B R$ 2.575: A's share (~R$ 8) is below R$ 100.
    const r = run(makeInput({ classes: [a, b, full], assets: [a1, b1, held], quotes }), 300);
    expect(values(r)).toEqual({ B1: 300 });
    expect(codes(r.warnings)).toContain("below_min_purchase");
  });

  it("keeps the leftover when the other assets are already at their deficit", () => {
    const c = makeClass({ name: "Única", target: 1, minPurchase: 100 });
    const x = makeAsset({ ticker: "X", classId: c.id, source: "Crypto", manualWeight: 9 });
    const z = makeAsset({ ticker: "Z", classId: c.id, source: "Crypto", manualWeight: 1 });
    const quotes = { X: makeQuote("X", 1), Z: makeQuote("Z", 1) };
    // Empty portfolio: deficits X 450, Z 50. Z is skipped and X never buys past its deficit.
    const r = run(makeInput({ classes: [c], assets: [x, z], quotes }), 500);
    expect(values(r)).toEqual({ X: 450 });
    expect(r.leftover).toBeCloseTo(50, 6);
  });

  it("checks the minimum on whole B3 shares, and one share above it is enough", () => {
    // R$ 110 each: CHEAP buys 2 × R$ 40 = R$ 80 < R$ 100, so it is skipped.
    const cheap = run(
      portfolio(100, [
        { ticker: "CHEAP3", weight: 1, b3Price: 40 },
        { ticker: "Y", weight: 1 },
      ]),
      220,
    );
    expect(values(cheap)).toEqual({ Y: 220 });
    // R$ 150 each: one share of R$ 120 already passes R$ 100.
    const share = run(
      portfolio(100, [
        { ticker: "SHARE3", weight: 1, b3Price: 120 },
        { ticker: "Y", weight: 1 },
      ]),
      300,
    );
    expect(values(share)).toEqual({ SHARE3: 120, Y: 180 });
    for (const p of [...cheap.purchases, ...share.purchases])
      expect(p.value).toBeGreaterThanOrEqual(100);
  });

  it("a small contribution ends in a single purchase, on the largest deficit", () => {
    const r = run(
      portfolio(100, [
        { ticker: "X", weight: 2 },
        { ticker: "Y", weight: 1 },
      ]),
      150,
    );
    expect(values(r)).toEqual({ X: 150 });
    expect(r.warnings.find((w) => w.code === "below_min_purchase")?.message).toContain(": Y");
  });

  it("when no purchase reaches a minimum, everything goes to the largest deficit, with a warning", () => {
    const r = run(
      portfolio(300, [
        { ticker: "X", weight: 2 },
        { ticker: "Y", weight: 1 },
      ]),
      150,
    );
    expect(values(r)).toEqual({ X: 150 });
    expect(r.warnings).toContainEqual({
      code: "min_purchase_not_reached",
      message: "O aporte não alcança o mínimo de compra: vai todo para X, o mais longe da meta",
      assetId: expect.any(Number),
      ticker: "X",
    });
    expect(r.warnings.find((w) => w.code === "below_min_purchase")?.message).toContain(": Y");
  });

  it("the asset's own minimum overrides the class's, and 0 turns it off", () => {
    const assets = [
      { ticker: "X", weight: 4, minPurchase: 300 },
      { ticker: "Y", weight: 4 },
      { ticker: "Z", weight: 2, minPurchase: 0 },
    ];
    // Without minimums: X 200, Y 200, Z 100. X (R$ 300) is skipped; Z would pass R$ 100 anyway.
    const r = run(portfolio(100, assets), 500);
    expect(Object.keys(values(r)).sort()).toEqual(["Y", "Z"]);
    expect(r.invested).toBeCloseTo(500, 6);
    // With a class minimum of R$ 150, Z (R$ 0 = no minimum) still buys under it.
    const off = run(
      portfolio(150, [
        { ticker: "Y", weight: 8 },
        { ticker: "Z", weight: 1, minPurchase: 0 },
      ]),
      450,
    );
    expect(values(off)).toEqual({ Y: 400, Z: 50 });
  });

  it("an asset that does not accept contributions stays out, whatever its minimum", () => {
    const input = portfolio(100, [
      { ticker: "X", weight: 1 },
      { ticker: "OFF", weight: 1 },
    ]);
    input.assets = input.assets.map((a) =>
      a.ticker === "OFF" ? { ...a, acceptsContribution: false } : a,
    );
    expect(Object.keys(values(run(input, 1000)))).toEqual(["X"]);
  });

  it("tag limits stay hard caps", () => {
    const input = portfolio(100, [
      { ticker: "X", weight: 1 },
      { ticker: "GOLD", weight: 1 },
    ]);
    input.assets = input.assets.map((a) => (a.ticker === "GOLD" ? { ...a, exposure: "Ouro" } : a));
    // Total after R$ 10.500: Ouro may hold R$ 52,50 — below the R$ 100 minimum, so GOLD buys nothing.
    const r = run(input, 500, [makeTagLimit("exposure", "Ouro", 0.005)]);
    expect(values(r)).toEqual({ X: 500 });
  });
});
