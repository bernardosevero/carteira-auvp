import type {
  ContributionError,
  ContributionResult,
  ContributionWarning,
  EvaluatedAsset,
  PortfolioEvaluation,
  SuggestedPurchase,
  TagLimit,
} from "./types";

const EPSILON = 1e-9;
/** Fractional sources (US, Crypto, Fund) are bought with up to 6 decimals. */
const FRACTION_DECIMALS = 6;
const FRACTION_STEP = 10 ** FRACTION_DECIMALS;
/** Manual-source assets (CDB/LCA/LCI) are bought by value, in cents, at price 1. */
const MANUAL_STEP = 100;
/** Recomputing the tag rooms against the invested total settles in 1–2 rounds; this is a safety stop. */
const MAX_CAP_ROUNDS = 10;

const pct = (value: number) =>
  `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const sumOf = (values: Iterable<number>) => [...values].reduce((sum, v) => sum + v, 0);

/** Smallest purchasable quantity per step (1 share on B3, 6 decimals or cents otherwise). */
function stepOf(asset: EvaluatedAsset) {
  if (asset.asset.source === "B3") return 1;
  return asset.asset.source === "Manual" ? MANUAL_STEP : FRACTION_STEP;
}

/** Rounds a quantity down to what the source allows. */
function floorQuantity(asset: EvaluatedAsset, quantity: number) {
  if (asset.asset.source === "B3") return Math.floor(quantity + EPSILON);
  const step = stepOf(asset);
  return Math.floor(quantity * step + EPSILON) / step;
}

/** Unit price used to buy: BRL quote, or 1 for Manual (bought by value). */
function buyPrice(asset: EvaluatedAsset) {
  return asset.asset.source === "Manual" ? 1 : asset.priceBRL;
}

function findErrors(evaluation: PortfolioEvaluation, amount: number): ContributionError[] {
  const errors: ContributionError[] = [];
  if (!Number.isFinite(amount) || amount <= 0) {
    errors.push({ code: "invalid_amount", message: "Informe um valor de aporte maior que zero." });
  }

  const targetSum = evaluation.classes.reduce((sum, c) => sum + c.assetClass.target, 0);
  if (Math.abs(targetSum - 1) > 1e-6) {
    errors.push({
      code: "invalid_targets",
      message: `As metas das classes somam ${pct(targetSum)} (precisam somar 100%).`,
    });
  }

  for (const a of evaluation.assets) {
    const ref = { assetId: a.asset.id, ticker: a.asset.ticker };
    if (!a.assetClass) {
      errors.push({ code: "missing_class", message: `${a.asset.ticker}: sem classe`, ...ref });
    } else if (a.scoreOrigin === "incomplete") {
      errors.push({
        code: "incomplete_questionnaire",
        message: `${a.asset.ticker}: ${plural(a.missing, "falta 1 resposta", `faltam ${a.missing} respostas`)}`,
        ...ref,
      });
    }
    if (a.eligible && a.asset.source !== "Manual" && a.priceBRL === null) {
      errors.push({ code: "missing_quote", message: `${a.asset.ticker}: sem cotação`, ...ref });
    }
  }
  return errors;
}

function findWarnings(evaluation: PortfolioEvaluation, caps: Cap[]): ContributionWarning[] {
  const warnings: ContributionWarning[] = [];
  for (const c of evaluation.classes) {
    if (c.assetClass.target > 0 && c.eligibleCount === 0) {
      warnings.push({
        code: "class_without_eligible",
        message: `${c.assetClass.name} tem meta mas nenhum ativo recebe aporte`,
      });
    }
  }
  const unverified = evaluation.assets.filter((a) => a.scoreOrigin === "imported").length;
  if (unverified > 0) {
    warnings.push({
      code: "unverified_score",
      message: `${unverified} ${plural(unverified, "ativo com nota não verificada", "ativos com nota não verificada")} (nota importada)`,
    });
  }
  for (const cap of caps.filter((cap) => isOverLimit(cap, evaluation))) {
    warnings.push({
      code: "tag_over_limit",
      message: `${cap.limit.value} está em ${pct(cap.valueBRL / evaluation.totalValue)}, limite ${pct(cap.limit.maxPct)}`,
    });
  }
  return warnings;
}

// ---------- Tag limits ----------

/** A tag limit with the assets that carry its value. */
interface Cap {
  limit: TagLimit;
  members: EvaluatedAsset[];
  /** Current value of the members (BRL). */
  valueBRL: number;
}

function capsOf(evaluation: PortfolioEvaluation, limits: TagLimit[]): Cap[] {
  return limits.map((limit) => {
    const members = evaluation.assets.filter((a) => a.asset[limit.field] === limit.value);
    return { limit, members, valueBRL: sumOf(members.map((a) => a.valueBRL ?? 0)) };
  });
}

/** The tag already holds more than its cap, before the contribution. */
function isOverLimit(cap: Cap, evaluation: PortfolioEvaluation) {
  return (
    evaluation.totalValue > 0 && cap.valueBRL / evaluation.totalValue > cap.limit.maxPct + EPSILON
  );
}

/** How much the contribution may still put in each tag: max(0, max % × total after − current value). */
function roomsFor(caps: Cap[], totalAfter: number): Map<Cap, number> {
  return new Map(
    caps.map((cap) => [cap, Math.max(0, cap.limit.maxPct * totalAfter - cap.valueBRL)]),
  );
}

// ---------- Calculation ----------

interface Deficits {
  byAsset: Map<EvaluatedAsset, number>;
  /** Caps that cut some deficit. */
  trimmed: Set<Cap>;
}

/**
 * Deficit (BRL) of each eligible asset after the contribution (steps 1–3 of the algorithm, README).
 *
 * Within a class, assets share what the class may still hold by weight, and
 * together never ask for more than the class is missing. An asset whose tag has
 * no room left is frozen at what still fits, like a non-eligible asset:
 * the rest of its share goes to the other eligible assets of the class. Each
 * round freezes at least one asset, so the loop ends.
 */
function deficits(
  evaluation: PortfolioEvaluation,
  amount: number,
  caps: Cap[],
  rooms: Map<Cap, number>,
): Deficits {
  const totalAfter = evaluation.totalValue + amount;
  const frozen = new Map<EvaluatedAsset, number>();
  const trimmed = new Set<Cap>();
  for (;;) {
    const byAsset = new Map(frozen);
    for (const c of evaluation.classes) {
      const members = evaluation.assets.filter((a) => a.assetClass?.id === c.assetClass.id);
      const eligible = members.filter((a) => a.eligible);
      const free = eligible.filter((a) => !frozen.has(a));
      // Non-eligible and frozen assets keep their value (plus what a frozen one still buys).
      const held = sumOf(
        members
          .filter((a) => !free.includes(a))
          .map((a) => (a.valueBRL ?? 0) + (frozen.get(a) ?? 0)),
      );
      const investable = Math.max(0, c.assetClass.target * totalAfter - held);
      const weightSum = sumOf(free.map((a) => a.weight));
      const wanted = free.map((a) => {
        const target = weightSum > 0 ? (investable * a.weight) / weightSum : 0;
        return Math.max(0, target - (a.valueBRL ?? 0));
      });
      // The class never buys past its own target, even when one asset is above its share.
      const classRoom = Math.max(
        0,
        c.assetClass.target * totalAfter -
          c.valueBRL -
          sumOf(eligible.map((a) => frozen.get(a) ?? 0)),
      );
      const wantedSum = sumOf(wanted);
      const scale = wantedSum > classRoom ? classRoom / wantedSum : 1;
      free.forEach((a, i) => byAsset.set(a, wanted[i] * scale));
    }

    // Caps whose free members want more than the room left: scale them down and freeze them.
    const factorByAsset = new Map<EvaluatedAsset, number>();
    for (const cap of caps) {
      const free = cap.members.filter((a) => !frozen.has(a) && (byAsset.get(a) ?? 0) > EPSILON);
      const wanted = sumOf(free.map((a) => byAsset.get(a)!));
      const room = rooms.get(cap)! - sumOf(cap.members.map((a) => frozen.get(a) ?? 0));
      if (wanted <= room + EPSILON) continue;
      trimmed.add(cap);
      const factor = Math.max(0, room) / wanted;
      for (const a of free) factorByAsset.set(a, Math.min(factorByAsset.get(a) ?? 1, factor));
    }
    if (factorByAsset.size === 0) return { byAsset, trimmed };
    for (const [a, factor] of factorByAsset) frozen.set(a, byAsset.get(a)! * factor);
  }
}

// ---------- Minimum purchase ----------

/** The asset's own minimum, else its class's; 0 = no minimum. */
function minPurchaseOf(a: EvaluatedAsset) {
  const min = a.asset.minPurchase ?? a.assetClass?.minPurchase ?? 0;
  return min > 0 ? min : 0;
}

const isBelowMin = (a: EvaluatedAsset, value: number) =>
  value > 0 && value < minPurchaseOf(a) - 0.005;

/**
 * Money (BRL) each asset receives before rounding (step 4). Without
 * skipped assets this is deficit × min(1, amount ÷ Σ deficits). The share of a
 * skipped asset stays in its class and goes to the other assets there by
 * deficit; what the class cannot take goes to the other classes by deficit, and
 * what nobody can take is leftover. No asset gets more than its deficit.
 */
function budgets(
  byAsset: Map<EvaluatedAsset, number>,
  amount: number,
  skipped: Set<EvaluatedAsset>,
) {
  const factor = Math.min(1, amount / sumOf(byAsset.values()));
  const budget = new Map<EvaluatedAsset, number>();
  const live = [...byAsset.keys()].filter((a) => !skipped.has(a) && byAsset.get(a)! > EPSILON);
  // Fills `assets` with `cash` proportionally to what each still misses; returns what did not fit.
  const fill = (assets: EvaluatedAsset[], cash: number) => {
    const missing = assets.map((a) => byAsset.get(a)! - (budget.get(a) ?? 0));
    const missingSum = sumOf(missing);
    const share = missingSum > cash ? cash / missingSum : 1;
    assets.forEach((a, i) => budget.set(a, (budget.get(a) ?? 0) + missing[i] * share));
    return Math.max(0, cash - missingSum);
  };

  let pool = 0;
  const classIds = new Set([...byAsset.keys()].map((a) => a.assetClass!.id));
  for (const classId of classIds) {
    const members = [...byAsset].filter(([a]) => a.assetClass!.id === classId);
    const classBudget = sumOf(members.map(([, deficit]) => deficit * factor));
    pool += fill(
      live.filter((a) => a.assetClass!.id === classId),
      classBudget,
    );
  }
  if (pool > EPSILON) fill(live, pool);
  return budget;
}

interface Plan {
  quantities: Map<EvaluatedAsset, number>;
  invested: number;
  deficitSum: number;
  trimmed: Set<Cap>;
  /** Assets left out because their purchase was below the minimum. */
  skipped: EvaluatedAsset[];
  /** Small contribution: no purchase reached a minimum, so all went to this asset. */
  forced: EvaluatedAsset | null;
}

/**
 * Steps 4–6 for a given set of tag rooms, then the minimum purchase
 *: while some purchase is below its minimum, the one with the smallest
 * deficit is skipped and its money redistributed (see `budgets`), so the
 * contribution concentrates on the assets furthest from target. Each round
 * skips one asset, so the loop ends. When nothing reaches a minimum, the
 * asset with the largest deficit that can be bought takes everything.
 */
function plan(
  evaluation: PortfolioEvaluation,
  amount: number,
  caps: Cap[],
  rooms: Map<Cap, number>,
): Plan {
  const { byAsset, trimmed } = deficits(evaluation, amount, caps, rooms);
  const deficitSum = sumOf(byAsset.values());
  const result = (
    quantities: Map<EvaluatedAsset, number>,
    skipped: EvaluatedAsset[],
    forced: EvaluatedAsset | null,
  ) => ({
    quantities,
    invested: sumOf([...quantities].map(([a, quantity]) => quantity * buyPrice(a)!)),
    deficitSum,
    trimmed,
    skipped,
    forced,
  });
  if (deficitSum <= EPSILON) return result(new Map(), [], null);

  const skipped = new Set<EvaluatedAsset>();
  for (;;) {
    const quantities = buy(byAsset, amount, caps, rooms, skipped);
    const below = [...quantities]
      .filter(([a, quantity]) => isBelowMin(a, quantity * buyPrice(a)!))
      .map(([a]) => a);
    if (below.length === 0) {
      const bought = [...quantities.values()].some((quantity) => quantity > 0);
      if (bought || skipped.size === 0) return result(quantities, [...skipped], null);
      break;
    }
    skipped.add(below.reduce((x, y) => (byAsset.get(y)! < byAsset.get(x)! ? y : x)));
  }

  // Nothing reached its minimum: the whole amount goes to the largest deficit.
  const candidates = [...byAsset.keys()].sort((x, y) => byAsset.get(y)! - byAsset.get(x)!);
  for (const forced of candidates) {
    const quantities = buy(
      byAsset,
      amount,
      caps,
      rooms,
      new Set(candidates.filter((a) => a !== forced)),
    );
    if ((quantities.get(forced) ?? 0) > 0)
      return result(
        quantities,
        [...skipped].filter((a) => a !== forced),
        forced,
      );
  }
  return result(new Map(), [...skipped], null);
}

/** Steps 4–6 with the skipped assets left out. */
function buy(
  byAsset: Map<EvaluatedAsset, number>,
  amount: number,
  caps: Cap[],
  rooms: Map<Cap, number>,
  skipped: Set<EvaluatedAsset>,
): Map<EvaluatedAsset, number> {
  // Step 4–5: split proportionally to deficits, rounded down per source.
  const budget = budgets(byAsset, amount, skipped);
  const quantities = new Map<EvaluatedAsset, number>();
  const remaining = new Map<EvaluatedAsset, number>();
  let cash = amount;
  for (const [a, deficit] of byAsset) {
    if (skipped.has(a)) continue;
    const price = buyPrice(a)!;
    const quantity = floorQuantity(a, (budget.get(a) ?? 0) / price);
    quantities.set(a, quantity);
    remaining.set(a, deficit - quantity * price);
    cash -= quantity * price;
  }

  // Room left in each tag after step 5; a whole B3 share may not push a tag past its cap.
  const roomLeft = new Map(
    caps.map((cap) => [
      cap,
      rooms.get(cap)! -
        sumOf(cap.members.map((a) => (quantities.get(a) ?? 0) * (buyPrice(a) ?? 0))),
    ]),
  );
  const capsOfAsset = (a: EvaluatedAsset) => caps.filter((cap) => cap.members.includes(a));
  const tagRoom = (a: EvaluatedAsset) =>
    Math.min(Infinity, ...capsOfAsset(a).map((cap) => roomLeft.get(cap)!));

  // Step 6: spend the leftover on the largest remaining deficit that fits.
  const exhausted = new Set<EvaluatedAsset>();
  for (;;) {
    let best: EvaluatedAsset | null = null;
    for (const [a, rest] of remaining) {
      if (exhausted.has(a) || rest <= EPSILON) continue;
      const unit = buyPrice(a)! / stepOf(a);
      if (unit > cash + EPSILON || unit > tagRoom(a) + EPSILON) continue;
      if (!best || rest > remaining.get(best)!) best = a;
    }
    if (!best) break;

    const price = buyPrice(best)!;
    const quantity =
      best.asset.source === "B3"
        ? 1
        : floorQuantity(best, Math.min(cash, remaining.get(best)!, tagRoom(best)) / price);
    if (quantity <= 0) {
      exhausted.add(best);
      continue;
    }
    quantities.set(best, quantities.get(best)! + quantity);
    remaining.set(best, remaining.get(best)! - quantity * price);
    cash -= quantity * price;
    for (const cap of capsOfAsset(best)) roomLeft.set(cap, roomLeft.get(cap)! - quantity * price);
  }
  return quantities;
}

/** Value each cap holds once the plan is bought. */
function capValueAfter(cap: Cap, p: Plan) {
  return (
    cap.valueBRL + sumOf(cap.members.map((a) => (p.quantities.get(a) ?? 0) * (buyPrice(a) ?? 0)))
  );
}

/**
 * Suggests purchases for a contribution (buy only, never sells), following the algorithm in the README ("How the contribution is calculated"):
 * proportional to deficits, B3 in whole shares, others in fractions, and the
 * rounding leftover spent on the asset with the largest remaining deficit.
 *
 * Tag limits are hard caps: a purchase never takes a tag past
 * `maxPct` of the portfolio after the contribution, and what does not fit goes
 * to the other assets of the class, or stays as leftover.
 *
 * No purchase is below the asset's minimum (the asset's own or its
 * class's): a smaller one is skipped and its money goes to the rest of the
 * class first, then to the other classes. A minimum never forces a purchase
 * past a deficit or a tag cap.
 */
export function calculateContribution(
  evaluation: PortfolioEvaluation,
  amount: number,
  limits: TagLimit[] = [],
): ContributionResult {
  const caps = capsOf(evaluation, limits);
  const errors = findErrors(evaluation, amount);
  const warnings = findWarnings(evaluation, caps);
  if (errors.length > 0) return { errors, warnings, purchases: [], invested: 0, leftover: 0 };

  // The rooms are shares of the portfolio after the contribution. When part of
  // the amount stays as leftover that total is smaller, so recompute against it.
  let p = plan(evaluation, amount, caps, roomsFor(caps, evaluation.totalValue + amount));
  for (let round = 0; round < MAX_CAP_ROUNDS; round++) {
    const totalAfter = evaluation.totalValue + p.invested;
    if (caps.every((cap) => capValueAfter(cap, p) <= cap.limit.maxPct * totalAfter + 1e-6)) break;
    p = plan(evaluation, amount, caps, roomsFor(caps, totalAfter));
  }

  for (const cap of p.trimmed) {
    if (isOverLimit(cap, evaluation)) continue; // already warned
    warnings.push({
      code: "tag_limit_reached",
      message: `${cap.limit.value} chegou ao limite de ${pct(cap.limit.maxPct)}: compra reduzida`,
    });
  }

  if (p.skipped.length > 0) {
    const n = p.skipped.length;
    const tickers = p.skipped.map((a) => a.asset.ticker).sort();
    warnings.push({
      code: "below_min_purchase",
      message: `${n} ${plural(n, "ativo abaixo do mínimo de compra ficou", "ativos abaixo do mínimo de compra ficaram")} para o próximo aporte: ${tickers.join(", ")}`,
    });
  }
  if (p.forced) {
    warnings.push({
      code: "min_purchase_not_reached",
      message: `O aporte não alcança o mínimo de compra: vai todo para ${p.forced.asset.ticker}, o mais longe da meta`,
      assetId: p.forced.asset.id,
      ticker: p.forced.asset.ticker,
    });
  }
  if (p.deficitSum <= EPSILON && p.trimmed.size === 0) {
    warnings.push({
      code: "no_deficit",
      message: "Nenhum ativo está abaixo do alvo; não há o que comprar.",
    });
  }
  if (p.trimmed.size > 0) {
    // Leftover beyond what the uncapped calculation leaves is money the caps kept out.
    const extra = plan(evaluation, amount, [], new Map()).invested - p.invested;
    if (extra >= 0.01) {
      warnings.push({
        code: "tag_limit_leftover",
        message: `${brl(extra)} não couberam nos limites por tag e ficaram na sobra`,
      });
    }
  }

  const purchased = [...p.quantities].filter(([, quantity]) => quantity > 0);
  const totalAfter = evaluation.totalValue + p.invested;
  const purchases: SuggestedPurchase[] = purchased
    .map(([a, quantity]) => {
      const priceBRL = buyPrice(a)!;
      const value = quantity * priceBRL;
      return {
        assetId: a.asset.id,
        ticker: a.asset.ticker,
        classId: a.assetClass!.id,
        source: a.asset.source,
        priceBRL,
        quantity: round(quantity, FRACTION_DECIMALS),
        value,
        pctBefore: a.currentPct,
        pctAfter: totalAfter > 0 ? ((a.valueBRL ?? 0) + value) / totalAfter : 0,
        idealPct: a.idealPctOfPortfolio,
      };
    })
    .sort((x, y) => y.value - x.value);

  return {
    errors,
    warnings,
    purchases,
    invested: p.invested,
    leftover: Math.max(0, amount - p.invested),
  };
}

function round(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
