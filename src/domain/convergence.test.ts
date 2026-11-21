// Convergence of the contribution (#18 §7): every contribution moves the
// portfolio towards the targets. Seeded random portfolios stand in for a
// property-testing library (no new dependency).
import { describe, expect, it } from "vitest";
import { SEED_CLASSES, SEED_TAG_LIMITS, VNQ_ANSWERS, seedAssets } from "@/db/seed";
import { applyPurchase } from "@/features/contribution/register-calc";
import { FAKE_PRICES } from "@/server/quotes/fake-prices";
import { evaluatePortfolio } from "./allocation";
import { calculateContribution } from "./contribution";
import { makeAsset, makeClass, makeInput, makeQuote, makeTagLimit } from "./test-helpers";
import type {
  Asset,
  AssetClass,
  ContributionResult,
  PortfolioEvaluation,
  PortfolioInput,
  Quote,
  Source,
  TagField,
  TagLimit,
} from "./types";

const AMOUNT = 2500;
const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

// ---------- Portfolios ----------

/** The seed portfolio priced with the e2e fake quotes. */
function seedPortfolio(): PortfolioInput {
  const classes = SEED_CLASSES.map((c, i) =>
    makeClass({ ...c, id: i + 1, questionnaire: c.questionnaire ?? null, color: c.color ?? null }),
  );
  const assets = seedAssets(new Map(classes.map((c) => [c.name, c.id]))).map((a, i) =>
    makeAsset({ ...a, id: 100 + i, classId: a.classId ?? null }),
  );
  const vnq = assets.find((a) => a.ticker === "VNQ")!;
  const quotes = Object.fromEntries(
    Object.entries(FAKE_PRICES).map(([id, { price, currency }]) => [
      id,
      makeQuote(id, price, currency),
    ]),
  );
  return makeInput({
    classes,
    assets,
    quotes,
    usdBrl: FAKE_PRICES.USDBRL.price,
    answersByAsset: { [vnq.id]: [...VNQ_ANSWERS] },
  });
}

/** Deterministic PRNG (mulberry32), so failures are reproducible by seed. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random portfolio where every class with a target has at least one eligible
 * asset (otherwise the calculation warns and that class cannot converge).
 */
function randomPortfolio(seed: number): PortfolioInput {
  const rand = rng(seed);
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const pick = <T>(items: readonly T[]) => items[int(0, items.length - 1)];

  const classCount = int(2, 5);
  const rawTargets = Array.from({ length: classCount }, () => (rand() < 0.15 ? 0 : rand()));
  if (sum(rawTargets) === 0) rawTargets[0] = 1;
  const targetSum = sum(rawTargets);
  // Round to 4 decimals (like the class form) and put the rounding on the largest class.
  const targets = rawTargets.map((t) => Math.round((t / targetSum) * 10_000) / 10_000);
  const largest = targets.indexOf(Math.max(...targets));
  targets[largest] =
    Math.round((1 - sum(targets.filter((_, i) => i !== largest))) * 10_000) / 10_000;

  const usdBrl = 4 + rand() * 2;
  const classes: AssetClass[] = [];
  const assets: Asset[] = [];
  const quotes: Record<string, Quote> = {};
  targets.forEach((target, ci) => {
    const questionnaire = rand() < 0.4;
    const assetClass = makeClass({
      id: ci + 1,
      name: `C${ci}`,
      target,
      mode: questionnaire ? "questionnaire" : "manual",
      questionnaire: questionnaire ? "stocks" : null,
    });
    classes.push(assetClass);
    const count = int(1, 5);
    for (let k = 0; k < count; k++) {
      const source: Source = pick(["B3", "B3", "US", "Crypto", "Manual"] as const);
      const ticker = `A${ci}_${k}`;
      // The first asset of a class with a target is always eligible.
      const forceEligible = k === 0 && target > 0;
      const weight = forceEligible ? int(1, 10) : int(-3, 10);
      const price =
        source === "B3"
          ? 5 + rand() * 300
          : source === "US"
            ? 20 + rand() * 600
            : 100 + rand() * 5000;
      const currency = source === "US" ? "USD" : "BRL";
      const asset = makeAsset({
        id: 100 * (ci + 1) + k,
        ticker,
        classId: assetClass.id,
        source,
        currency,
        quoteId: source === "Manual" ? null : ticker,
        quantity:
          source === "B3"
            ? int(0, 200)
            : source === "Manual"
              ? 1
              : Math.round(rand() * 20 * 1e6) / 1e6,
        manualValue: source === "Manual" ? Math.round(rand() * 20_000 * 100) / 100 : null,
        importedScore: questionnaire ? weight : null,
        manualWeight: questionnaire ? null : Math.max(0, weight),
        acceptsContribution: forceEligible || rand() > 0.15,
      });
      assets.push(asset);
      if (source !== "Manual") quotes[ticker] = makeQuote(ticker, price, currency);
    }
  });
  return makeInput({ classes, assets, quotes, usdBrl });
}

// ---------- Helpers ----------

const evaluate = (input: PortfolioInput) => evaluatePortfolio(input);

/** Applies the suggested purchases with applyPurchase (prices back in each asset's own currency). */
function applyContribution(input: PortfolioInput, result: ContributionResult): PortfolioInput {
  const purchases = new Map(result.purchases.map((p) => [p.assetId, p]));
  return {
    ...input,
    assets: input.assets.map((asset) => {
      const p = purchases.get(asset.id);
      if (!p) return asset;
      const price = asset.currency === "USD" ? p.priceBRL / input.usdBrl! : p.priceBRL;
      return { ...asset, ...applyPurchase(asset, p.quantity, price) };
    }),
  };
}

const totalAbsDeviation = (e: PortfolioEvaluation) =>
  sum(e.classes.map((c) => Math.abs(c.deviation))) +
  sum(e.assets.map((a) => Math.abs(a.deviation)));
const maxClassDeviation = (e: PortfolioEvaluation) =>
  Math.max(...e.classes.map((c) => Math.abs(c.deviation)));

const RANDOM_SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);

/** The seed plus the first `n` random portfolios, as [name, input] rows for it.each. */
const cases = (n: number): [string, PortfolioInput][] => [
  ["seed", seedPortfolio()],
  ...RANDOM_SEEDS.slice(0, n).map((s): [string, PortfolioInput] => [
    `random #${s}`,
    randomPortfolio(s),
  ]),
];

// ---------- Tests ----------

describe("ideal % per asset and class", () => {
  it.each(cases(50))(
    "%s: ideal % of class = weight ÷ eligible weights, of portfolio = target × that, summing to 100%",
    (_, input) => {
      const e = evaluate(input);
      for (const c of e.classes) {
        const members = e.assets.filter((a) => a.assetClass?.id === c.assetClass.id);
        const weightSum = sum(members.filter((a) => a.eligible).map((a) => a.weight));
        expect(c.weightSum).toBeCloseTo(weightSum, 9);
        for (const a of members) {
          expect(a.idealPctOfClass).toBeCloseTo(weightSum > 0 ? a.weight / weightSum : 0, 9);
          expect(a.idealPctOfPortfolio).toBeCloseTo(c.assetClass.target * a.idealPctOfClass, 9);
        }
        if (c.eligibleCount > 0)
          expect(sum(members.map((a) => a.idealPctOfClass))).toBeCloseTo(1, 9);
      }
      expect(sum(e.assets.map((a) => a.idealPctOfPortfolio))).toBeCloseTo(1, 9);
    },
  );
});

describe("a contribution never worsens the deviation", () => {
  it.each(cases(RANDOM_SEEDS.length))("%s", (_, input) => {
    const before = evaluate(input);
    const result = calculateContribution(before, AMOUNT);
    expect(result.errors).toEqual([]);
    const after = evaluate(applyContribution(input, result));
    expect(totalAbsDeviation(after)).toBeLessThanOrEqual(totalAbsDeviation(before) + 1e-9);
    expect(after.totalValue).toBeCloseTo(before.totalValue + result.invested, 6);
  });
});

describe("only buys what is below target, never overshooting by more than one B3 share", () => {
  it.each(cases(RANDOM_SEEDS.length))("%s", (_, input) => {
    const before = evaluate(input);
    const result = calculateContribution(before, AMOUNT);
    const totalAfter = before.totalValue + AMOUNT;
    const byId = new Map(before.assets.map((a) => [a.asset.id, a]));
    // One whole share of slack on B3; cents/6-decimal rounding elsewhere.
    const slack = (p: ContributionResult["purchases"][number]) =>
      p.source === "B3" ? p.priceBRL : 0.01;

    for (const p of result.purchases) {
      const a = byId.get(p.assetId)!;
      expect(a.eligible).toBe(true);
      const targetValue = a.idealPctOfPortfolio * totalAfter;
      expect(a.valueBRL ?? 0).toBeLessThan(targetValue);
      expect((a.valueBRL ?? 0) + p.value).toBeLessThanOrEqual(targetValue + slack(p) + 1e-6);
    }
    for (const c of before.classes) {
      const bought = result.purchases.filter((p) => p.classId === c.assetClass.id);
      if (bought.length === 0) continue;
      expect(c.valueBRL).toBeLessThan(c.assetClass.target * totalAfter);
      expect(c.valueBRL + sum(bought.map((p) => p.value))).toBeLessThanOrEqual(
        c.assetClass.target * totalAfter + sum(bought.map(slack)) + 1e-6,
      );
    }
  });

  // Asset deficits are capped by the class deficit (#27), so an over-target
  // class does not buy an under-target asset inside it.
  it("never buys into a class that is already above its target", () => {
    const a = makeClass({ name: "A", target: 0.5 });
    const b = makeClass({ name: "B", target: 0.5 });
    const heavy = makeAsset({
      ticker: "HEAVY",
      classId: a.id,
      source: "US",
      currency: "USD",
      quantity: 180,
      manualWeight: 1,
    });
    const light = makeAsset({
      ticker: "LIGHT",
      classId: a.id,
      source: "US",
      currency: "USD",
      quantity: 0,
      manualWeight: 1,
    });
    const other = makeAsset({
      ticker: "OTHER",
      classId: b.id,
      source: "US",
      currency: "USD",
      quantity: 20,
      manualWeight: 1,
    });
    const quotes = Object.fromEntries(
      [heavy, light, other].map((x) => [x.ticker, makeQuote(x.ticker, 1, "USD")]),
    );
    // Total R$ 1.000: A holds 90% (target 50%), B 10%.
    const before = evaluate(
      makeInput({ classes: [a, b], assets: [heavy, light, other], quotes, usdBrl: 5 }),
    );
    const result = calculateContribution(before, 100);
    expect(result.purchases.map((p) => p.ticker)).toEqual(["OTHER"]);
  });
});

describe("whoever is furthest from the target gets more", () => {
  it("splits proportionally to each class deficit (fractional sources, no rounding)", () => {
    const classes = [0.5, 0.3, 0.2].map((target, i) =>
      makeClass({ id: i + 1, name: `C${i}`, target }),
    );
    const assets = classes.map((c, i) =>
      makeAsset({
        ticker: `US${i}`,
        classId: c.id,
        source: "US",
        currency: "USD",
        quantity: [10, 1, 2][i],
        manualWeight: 1,
      }),
    );
    const quotes = Object.fromEntries(
      assets.map((a) => [a.ticker, makeQuote(a.ticker, 100, "USD")]),
    );
    const before = evaluate(makeInput({ classes, assets, quotes, usdBrl: 5 }));
    const amount = 1000; // less than the total deficit, so everything is scaled down
    const result = calculateContribution(before, amount);

    const totalAfter = before.totalValue + amount;
    const deficits = before.classes.map((c) =>
      Math.max(0, c.assetClass.target * totalAfter - c.valueBRL),
    );
    const bought = before.classes.map((c) =>
      sum(result.purchases.filter((p) => p.classId === c.assetClass.id).map((p) => p.value)),
    );
    expect(sum(deficits)).toBeGreaterThan(amount);
    expect(deficits[0]).toBe(0); // C0 is above target and gets nothing
    expect(bought[0]).toBe(0);
    for (const i of [1, 2]) expect(bought[i] / amount).toBeCloseTo(deficits[i] / sum(deficits), 4);
    expect(bought[1]).toBeGreaterThan(bought[2]);
  });

  it("on the seed, a class with a larger deficit never gets less (up to one B3 share)", () => {
    const before = evaluate(seedPortfolio());
    const result = calculateContribution(before, AMOUNT);
    const totalAfter = before.totalValue + AMOUNT;
    const rows = before.classes.map((c) => {
      const bought = result.purchases.filter((p) => p.classId === c.assetClass.id);
      return {
        deficit: Math.max(0, c.assetClass.target * totalAfter - c.valueBRL),
        value: sum(bought.map((p) => p.value)),
        maxShare: Math.max(0, ...bought.filter((p) => p.source === "B3").map((p) => p.priceBRL)),
      };
    });
    for (const x of rows) {
      for (const y of rows) {
        if (x.deficit > y.deficit)
          expect(x.value + x.maxShare + y.maxShare).toBeGreaterThanOrEqual(y.value);
      }
    }
  });
});

describe("convergence", () => {
  it("successive R$ 2.500 contributions from the seed shrink the largest class deviation below 1 pp", () => {
    // Seed starts at ~8.8 pp and crosses 1 pp after ~15 contributions; from then on
    // whole B3 shares make it wobble (0.2–0.6 pp), so only "stays below" is required.
    let input = seedPortfolio();
    const history = [maxClassDeviation(evaluate(input))];
    for (let i = 0; i < 30; i++) {
      const result = calculateContribution(evaluate(input), AMOUNT);
      expect(result.errors).toEqual([]);
      input = applyContribution(input, result);
      history.push(maxClassDeviation(evaluate(input)));
    }
    const converged = history.findIndex((d) => d < 0.01);
    expect(converged).toBeGreaterThan(0);
    for (let i = 1; i <= converged; i++) expect(history[i]).toBeLessThan(history[i - 1]);
    for (const d of history.slice(converged)) expect(d).toBeLessThan(0.01);
  });

  it.each(RANDOM_SEEDS.slice(0, 50))(
    "random #%i: over 20 contributions the total deviation never grows beyond one B3 share of rounding",
    (seed) => {
      let input = randomPortfolio(seed);
      let previous = totalAbsDeviation(evaluate(input));
      for (let i = 0; i < 20; i++) {
        const result = calculateContribution(evaluate(input), AMOUNT);
        input = applyContribution(input, result);
        const after = evaluate(input);
        // A whole share bought past an asset's ideal counts twice (asset and class).
        const share = Math.max(
          0,
          ...result.purchases.filter((p) => p.source === "B3").map((p) => p.priceBRL),
        );
        const current = totalAbsDeviation(after);
        expect(current).toBeLessThanOrEqual(previous + (2 * share) / after.totalValue + 1e-9);
        previous = current;
      }
    },
  );
});

describe("edge cases", () => {
  const quotesFor = (...assets: Asset[]) =>
    Object.fromEntries(
      assets.filter((a) => a.quoteId).map((a) => [a.quoteId!, makeQuote(a.quoteId!, 10)]),
    );

  it("a class with a 0% target receives nothing", () => {
    const a = makeClass({ name: "A", target: 1 });
    const zero = makeClass({ name: "Zero", target: 0 });
    const x = makeAsset({ ticker: "X", classId: a.id, manualWeight: 1 });
    const z = makeAsset({ ticker: "Z", classId: zero.id, manualWeight: 1 });
    const r = calculateContribution(
      evaluate(makeInput({ classes: [a, zero], assets: [x, z], quotes: quotesFor(x, z) })),
      100,
    );
    expect(r.purchases.map((p) => p.ticker)).toEqual(["X"]);
  });

  it("a class without eligible assets is skipped with a warning; the others still buy", () => {
    const a = makeClass({ name: "A", target: 0.5 });
    const b = makeClass({ name: "B", target: 0.5 });
    const x = makeAsset({ ticker: "X", classId: a.id, manualWeight: 1 });
    const y = makeAsset({ ticker: "Y", classId: b.id, manualWeight: 0 });
    const r = calculateContribution(
      evaluate(makeInput({ classes: [a, b], assets: [x, y], quotes: quotesFor(x, y) })),
      100,
    );
    expect(r.warnings.map((w) => w.code)).toContain("class_without_eligible");
    expect(r.purchases.map((p) => p.ticker)).toEqual(["X"]);
  });

  it("assets with weight 0 or a negative score are never bought", () => {
    const stocks = makeClass({
      name: "Ações",
      target: 1,
      mode: "questionnaire",
      questionnaire: "stocks",
    });
    const good = makeAsset({ ticker: "GOOD3", classId: stocks.id, importedScore: 5 });
    const zero = makeAsset({ ticker: "ZERO3", classId: stocks.id, importedScore: 0 });
    const negative = makeAsset({ ticker: "NEG3", classId: stocks.id, importedScore: -4 });
    const e = evaluate(
      makeInput({
        classes: [stocks],
        assets: [good, zero, negative],
        quotes: quotesFor(good, zero, negative),
      }),
    );
    expect(e.assets.map((a) => [a.asset.ticker, a.weight, a.eligible])).toEqual([
      ["GOOD3", 5, true],
      ["ZERO3", 0, false],
      ["NEG3", 0, false],
    ]);
    expect(calculateContribution(e, 1000).purchases.map((p) => p.ticker)).toEqual(["GOOD3"]);
  });

  it("a B3 share pricier than its deficit overshoots by less than one share, or is not bought", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const cheap = makeAsset({
      ticker: "VT",
      classId: c.id,
      source: "US",
      currency: "USD",
      manualWeight: 9,
    });
    const pricey = makeAsset({ ticker: "CARO3", classId: c.id, manualWeight: 1 });
    const quotes = { VT: makeQuote("VT", 100, "USD"), CARO3: makeQuote("CARO3", 300) };
    // Deficits for R$ 1.000: VT 900, CARO3 100 (< one share of 300).
    const r = calculateContribution(
      evaluate(makeInput({ classes: [c], assets: [cheap, pricey], quotes, usdBrl: 5 })),
      1000,
    );
    const caro = r.purchases.find((p) => p.ticker === "CARO3");
    expect(caro?.quantity ?? 0).toBeLessThanOrEqual(1);
    if (caro) expect(caro.value - 100).toBeLessThan(300);
    expect(r.invested + r.leftover).toBeCloseTo(1000, 6);
  });

  it("buys fractional USD units with up to 6 decimals, priced with the exchange rate", () => {
    const c = makeClass({ name: "Única", target: 1 });
    const voo = makeAsset({
      ticker: "VOO",
      classId: c.id,
      source: "US",
      currency: "USD",
      manualWeight: 1,
    });
    const r = calculateContribution(
      evaluate(
        makeInput({
          classes: [c],
          assets: [voo],
          quotes: { VOO: makeQuote("VOO", 698.58, "USD") },
          usdBrl: 5.3716,
        }),
      ),
      AMOUNT,
    );
    const [p] = r.purchases;
    expect(p.priceBRL).toBeCloseTo(698.58 * 5.3716, 9);
    expect(Math.round(p.quantity * 1e6) / 1e6).toBe(p.quantity);
    expect(p.quantity).not.toBe(Math.floor(p.quantity));
    expect(r.leftover).toBeLessThan(p.priceBRL / 1e6 + 1e-9);
  });
});

// ---------- Tag limits (#27) ----------

/** The seed with its tag limits (Ouro ≤ 5%). */
const seedLimits = (): TagLimit[] =>
  SEED_TAG_LIMITS.map((l) => makeTagLimit(l.field, l.value, l.maxPct));

/**
 * Gives the assets of a random portfolio random sector/exposure/tag values and
 * caps some of them, with its own PRNG so the portfolio itself is unchanged.
 */
function randomLimits(input: PortfolioInput, seed: number): [PortfolioInput, TagLimit[]] {
  const rand = rng(seed + 10_000);
  const fields: TagField[] = ["sector", "exposure", "tag"];
  const values = ["X", "Y", "Z"];
  const assets = input.assets.map((a) => {
    const tagged = { ...a };
    for (const field of fields)
      if (rand() < 0.4) tagged[field] = values[Math.floor(rand() * values.length)];
    return tagged;
  });
  const limits = fields.flatMap((field) =>
    values
      .filter(() => rand() < 0.4)
      .map((value) => makeTagLimit(field, value, 0.02 + rand() * 0.3)),
  );
  return [{ ...input, assets }, limits];
}

/** The seed and the first `n` random portfolios, each with its limits. */
const limitCases = (n: number): [string, PortfolioInput, TagLimit[]][] => [
  ["seed", seedPortfolio(), seedLimits()],
  ...RANDOM_SEEDS.slice(0, n).map((s): [string, PortfolioInput, TagLimit[]] => [
    `random #${s}`,
    ...randomLimits(randomPortfolio(s), s),
  ]),
];

const tagValue = (e: PortfolioEvaluation, limit: TagLimit) =>
  sum(e.assets.filter((a) => a.asset[limit.field] === limit.value).map((a) => a.valueBRL ?? 0));

describe("tag limits", () => {
  it.each(limitCases(RANDOM_SEEDS.length))(
    "%s: no tag ends above its cap because of the contribution, and the deviation never worsens",
    (_, input, limits) => {
      const before = evaluate(input);
      const result = calculateContribution(before, AMOUNT, limits);
      expect(result.errors).toEqual([]);
      const after = evaluate(applyContribution(input, result));
      for (const limit of limits) {
        // A tag already above its cap gets nothing; any other ends at most at the cap.
        expect(tagValue(after, limit)).toBeLessThanOrEqual(
          Math.max(tagValue(before, limit), limit.maxPct * after.totalValue) + 1e-6,
        );
      }
      expect(totalAbsDeviation(after)).toBeLessThanOrEqual(totalAbsDeviation(before) + 1e-9);
      expect(result.invested + result.leftover).toBeCloseTo(AMOUNT, 6);
    },
  );

  it("on the seed, IAU stays at or below 5% over 20 contributions", () => {
    let input = seedPortfolio();
    const [gold] = seedLimits();
    for (let i = 0; i < 20; i++) {
      const result = calculateContribution(evaluate(input), AMOUNT, [gold]);
      input = applyContribution(input, result);
      const after = evaluate(input);
      expect(tagValue(after, gold) / after.totalValue).toBeLessThanOrEqual(0.05 + 1e-9);
    }
  });
});

// ---------- Minimum purchase (#38) ----------

/**
 * Gives the classes of a random portfolio random minimums (none, R$ 0, 50, 100
 * or 300) and overrides some assets, with its own PRNG so the portfolio itself
 * is unchanged.
 */
function randomMins(input: PortfolioInput, seed: number): PortfolioInput {
  const rand = rng(seed + 20_000);
  const pickMin = () => [null, 0, 50, 100, 300][Math.floor(rand() * 5)];
  return {
    ...input,
    classes: input.classes.map((c) => ({ ...c, minPurchase: pickMin() })),
    assets: input.assets.map((a) => (rand() < 0.2 ? { ...a, minPurchase: pickMin() } : a)),
  };
}

const minOf = (e: PortfolioEvaluation, assetId: number) => {
  const a = e.assets.find((x) => x.asset.id === assetId)!;
  return a.asset.minPurchase ?? a.assetClass?.minPurchase ?? 0;
};

/** No purchase below its minimum, unless the contribution reached none and went to one asset. */
function expectMinimums(e: PortfolioEvaluation, result: ContributionResult) {
  const forced = result.warnings.find((w) => w.code === "min_purchase_not_reached");
  if (forced) expect(result.purchases.map((p) => p.ticker)).toEqual([forced.ticker]);
  else
    for (const p of result.purchases)
      expect(p.value).toBeGreaterThanOrEqual(minOf(e, p.assetId) - 0.005);
}

describe("minimum purchase", () => {
  const minCases = limitCases(RANDOM_SEEDS.length).map(
    ([name, input, limits], i): [string, PortfolioInput, TagLimit[]] => [
      name,
      randomMins(input, i),
      limits,
    ],
  );
  it.each(minCases)(
    "%s: no purchase below its minimum, tag caps hold, the deviation never worsens",
    (_, input, limits) => {
      const before = evaluate(input);
      const result = calculateContribution(before, AMOUNT, limits);
      expect(result.errors).toEqual([]);
      expectMinimums(before, result);
      const after = evaluate(applyContribution(input, result));
      for (const limit of limits) {
        expect(tagValue(after, limit)).toBeLessThanOrEqual(
          Math.max(tagValue(before, limit), limit.maxPct * after.totalValue) + 1e-6,
        );
      }
      expect(totalAbsDeviation(after)).toBeLessThanOrEqual(totalAbsDeviation(before) + 1e-9);
      expect(result.invested + result.leftover).toBeCloseTo(AMOUNT, 6);
    },
  );

  it("on the seed (R$ 100 on the equity classes), R$ 2.500 buys nothing under R$ 100 and invests almost all", () => {
    const before = evaluate(seedPortfolio());
    const result = calculateContribution(before, AMOUNT, seedLimits());
    expect(result.purchases.length).toBeGreaterThan(0);
    expectMinimums(before, result);
    expect(result.purchases.every((p) => minOf(before, p.assetId) === 0 || p.value >= 100)).toBe(
      true,
    );
    expect(result.leftover).toBeLessThan(100);
  });

  it("on the seed, R$ 150 makes a single purchase and warns", () => {
    const result = calculateContribution(evaluate(seedPortfolio()), 150, seedLimits());
    expect(result.purchases).toHaveLength(1);
    expect(result.warnings.map((w) => w.code)).toContain("below_min_purchase");
  });

  it.each(RANDOM_SEEDS.slice(0, 50))(
    "random #%i with minimums: over 20 contributions the total deviation never grows beyond one B3 share",
    (seed) => {
      let input = randomMins(randomPortfolio(seed), seed);
      let previous = totalAbsDeviation(evaluate(input));
      for (let i = 0; i < 20; i++) {
        const before = evaluate(input);
        const result = calculateContribution(before, AMOUNT);
        expectMinimums(before, result);
        input = applyContribution(input, result);
        const after = evaluate(input);
        const share = Math.max(
          0,
          ...result.purchases.filter((p) => p.source === "B3").map((p) => p.priceBRL),
        );
        const current = totalAbsDeviation(after);
        expect(current).toBeLessThanOrEqual(previous + (2 * share) / after.totalValue + 1e-9);
        previous = current;
      }
    },
  );
});
