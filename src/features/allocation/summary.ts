import type { EvaluatedAsset, PortfolioEvaluation, Questionnaire, TagLimit } from "@/domain/types";

/** Deviations beyond this (in either direction) are highlighted. */
export const DEVIATION_ALERT = 0.02;

export type DeviationStatus = "below" | "on_target" | "above";

export function deviationStatus(deviation: number): DeviationStatus {
  if (deviation < -DEVIATION_ALERT) return "below";
  if (deviation > DEVIATION_ALERT) return "above";
  return "on_target";
}

export interface TagSummary {
  tag: string;
  valueBRL: number;
  /** Share of the whole portfolio. */
  pct: number;
  /** Share of the summarized assets that have the field (e.g. of the stocks with a sector). */
  groupPct: number;
  count: number;
  /** The assets with this value, largest position first (#23). */
  assets: EvaluatedAsset[];
}

export type TagField = "sector" | "exposure" | "tag";

/** Side of a sector, from the questionnaire of the asset's class (#23). */
export type SectorSide = Questionnaire | "other";

export type TagGroupKey = `sector_${SectorSide}` | "exposure" | "tag";

const byValue = (a: EvaluatedAsset, b: EvaluatedAsset) => (b.valueBRL ?? 0) - (a.valueBRL ?? 0);

export function sectorSide(a: EvaluatedAsset): SectorSide {
  return a.assetClass?.questionnaire ?? "other";
}

/** Value and share of the portfolio per value of a tag field (assets without one are left out). */
export function summarizeTags(
  evaluation: PortfolioEvaluation,
  field: TagField = "tag",
  assets: EvaluatedAsset[] = evaluation.assets,
): TagSummary[] {
  const byTag = new Map<string, TagSummary>();
  let groupValue = 0;
  for (const a of assets) {
    const tag = a.asset[field];
    if (!tag) continue;
    const entry = byTag.get(tag) ?? { tag, valueBRL: 0, pct: 0, groupPct: 0, count: 0, assets: [] };
    entry.valueBRL += a.valueBRL ?? 0;
    entry.count += 1;
    entry.assets.push(a);
    groupValue += a.valueBRL ?? 0;
    byTag.set(tag, entry);
  }
  return [...byTag.values()]
    .map((t) => ({
      ...t,
      pct: evaluation.totalValue > 0 ? t.valueBRL / evaluation.totalValue : 0,
      groupPct: groupValue > 0 ? t.valueBRL / groupValue : 0,
      assets: t.assets.sort(byValue),
    }))
    .sort((a, b) => b.valueBRL - a.valueBRL);
}

/** The cap set for a tag value (#27) and whether its current share is above it; null without a limit. */
export function tagLimitStatus(limits: TagLimit[], field: TagField, tag: TagSummary) {
  const limit = limits.find((l) => l.field === field && l.value === tag.tag);
  return limit ? { maxPct: limit.maxPct, over: tag.pct > limit.maxPct + 1e-9 } : null;
}

export interface TagGroup {
  key: TagGroupKey;
  field: TagField;
  items: TagSummary[];
}

const SECTOR_SIDES: SectorSide[] = ["stocks", "real_estate", "other"];

/**
 * Sector summaries split by side (stocks / FIIs / other, #23), then exposure and free tags,
 * skipping empty groups (#18).
 */
export function summarizeTagGroups(evaluation: PortfolioEvaluation): TagGroup[] {
  const groups: TagGroup[] = [
    ...SECTOR_SIDES.map((side) => ({
      key: `sector_${side}` as const,
      field: "sector" as const,
      items: summarizeTags(
        evaluation,
        "sector",
        evaluation.assets.filter((a) => sectorSide(a) === side),
      ),
    })),
    { key: "exposure", field: "exposure", items: summarizeTags(evaluation, "exposure") },
    { key: "tag", field: "tag", items: summarizeTags(evaluation, "tag") },
  ];
  return groups.filter((g) => g.items.length > 0);
}

export interface AllocationWarnings {
  /** Sum of the class targets when it is not 100%; null otherwise. */
  targetSum: number | null;
  incomplete: EvaluatedAsset[];
  unverifiedCount: number;
  withoutQuote: EvaluatedAsset[];
  withoutClass: EvaluatedAsset[];
}

export function allocationWarnings(evaluation: PortfolioEvaluation): AllocationWarnings {
  const targetSum = evaluation.classes.reduce((sum, c) => sum + c.assetClass.target, 0);
  return {
    targetSum: Math.abs(targetSum - 1) > 1e-6 ? targetSum : null,
    incomplete: evaluation.assets.filter((a) => a.scoreOrigin === "incomplete"),
    unverifiedCount: evaluation.assets.filter((a) => a.scoreOrigin === "imported").length,
    withoutQuote: evaluation.assets.filter(
      (a) => a.asset.source !== "Manual" && a.priceBRL === null,
    ),
    withoutClass: evaluation.assets.filter((a) => a.assetClass === null),
  };
}
