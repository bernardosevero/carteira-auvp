import { evaluateScore } from "./score";
import type {
  Asset,
  AssetClass,
  EvaluatedAsset,
  EvaluatedClass,
  PortfolioEvaluation,
  PortfolioInput,
  Quote,
} from "./types";

/** Price of 1 unit in BRL; null without a quote (or without the exchange rate for USD). */
function priceInBRL(
  asset: Asset,
  quotes: Record<string, Quote>,
  usdBrl: number | null,
): number | null {
  if (asset.source === "Manual" || !asset.quoteId) return null;
  const quote = quotes[asset.quoteId];
  if (!quote) return null;
  if (quote.currency === "USD") return usdBrl === null ? null : quote.price * usdBrl;
  return quote.price;
}

function valueInBRL(asset: Asset, priceBRL: number | null): number | null {
  if (asset.source === "Manual") return asset.manualValue;
  return priceBRL === null ? null : asset.quantity * priceBRL;
}

/**
 * Evaluates the portfolio (#1): value in BRL, score, effective weight, ideal %
 * (of the class and of the portfolio), current % and deviation of each asset,
 * plus totals per class.
 */
export function evaluatePortfolio(input: PortfolioInput): PortfolioEvaluation {
  const { assets, answersByAsset, questionCountByQuestionnaire, quotes, usdBrl } = input;
  const classes = [...input.classes].sort((a, b) => a.sortOrder - b.sortOrder);
  const classById = new Map(classes.map((c) => [c.id, c]));

  const partial = assets.map((asset) => {
    const assetClass = (asset.classId !== null && classById.get(asset.classId)) || null;
    const priceBRL = priceInBRL(asset, quotes, usdBrl);
    const valueBRL = valueInBRL(asset, priceBRL);

    let score: number | null = null;
    let scoreOrigin: EvaluatedAsset["scoreOrigin"] = null;
    let missing = 0;
    let weight = 0;
    if (assetClass?.mode === "questionnaire" && assetClass.questionnaire) {
      const evaluation = evaluateScore(
        answersByAsset[asset.id] ?? [],
        questionCountByQuestionnaire[assetClass.questionnaire] ?? 0,
        asset.importedScore,
      );
      ({ score, missing } = evaluation);
      scoreOrigin = evaluation.origin;
      weight = Math.max(0, score ?? 0);
    } else if (assetClass) {
      weight = Math.max(0, asset.manualWeight ?? 0);
    }
    if (!asset.acceptsContribution) weight = 0;

    return {
      asset,
      assetClass,
      priceBRL,
      valueBRL,
      score,
      scoreOrigin,
      missing,
      weight,
      eligible: weight > 0,
    };
  });

  const totalValue = partial.reduce((sum, a) => sum + (a.valueBRL ?? 0), 0);
  const pctOf = (value: number | null) =>
    totalValue > 0 && value !== null ? value / totalValue : 0;

  const weightSumByClass = new Map<number, number>();
  for (const a of partial) {
    if (a.assetClass)
      weightSumByClass.set(
        a.assetClass.id,
        (weightSumByClass.get(a.assetClass.id) ?? 0) + a.weight,
      );
  }

  const evaluatedAssets: EvaluatedAsset[] = partial.map((a) => {
    const weightSum = a.assetClass ? (weightSumByClass.get(a.assetClass.id) ?? 0) : 0;
    const idealPctOfClass = weightSum > 0 ? a.weight / weightSum : 0;
    const idealPctOfPortfolio = (a.assetClass?.target ?? 0) * idealPctOfClass;
    const currentPct = pctOf(a.valueBRL);
    return {
      ...a,
      idealPctOfClass,
      idealPctOfPortfolio,
      currentPct,
      deviation: currentPct - idealPctOfPortfolio,
    };
  });

  const evaluatedClasses: EvaluatedClass[] = classes.map((assetClass: AssetClass) => {
    const members = evaluatedAssets.filter((a) => a.assetClass?.id === assetClass.id);
    const valueBRL = members.reduce((sum, a) => sum + (a.valueBRL ?? 0), 0);
    const currentPct = pctOf(valueBRL);
    return {
      assetClass,
      valueBRL,
      currentPct,
      deviation: currentPct - assetClass.target,
      weightSum: weightSumByClass.get(assetClass.id) ?? 0,
      eligibleCount: members.filter((a) => a.eligible).length,
    };
  });

  return { assets: evaluatedAssets, classes: evaluatedClasses, totalValue, usdBrl };
}
