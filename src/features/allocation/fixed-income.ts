import {
  MATURITY_BUCKET_LABELS,
  MATURITY_BUCKETS,
  maturityBucket,
  netOfTax,
  projectPrefixed,
  type MaturityBucket,
} from "@/domain/fixed-income";
import type { Asset, EvaluatedAsset } from "@/domain/types";

/** Today's date ("YYYY-MM-DD") in Brazil, where maturities are paid. */
export function todayInSaoPaulo(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(now);
}

/** Amount applied: the "Valor aplicado" of a Manual bond (stored in averagePrice), else cost basis. */
export function investedAmount(asset: Asset): number | null {
  if (asset.averagePrice === null) return null;
  return asset.source === "Manual" ? asset.averagePrice : asset.averagePrice * asset.quantity;
}

export interface MaturityProjection {
  gross: number;
  /** null without the purchase date or the amount applied (the tax bracket/gain is unknown). */
  net: number | null;
}

/** Value at maturity of a prefixed bond (#28); null for other indexers or missing data. */
export function projectAtMaturity(a: EvaluatedAsset, today: string): MaturityProjection | null {
  const { indexer, rate, maturityDate, purchaseDate, taxExempt } = a.asset;
  if (indexer !== "pre" || rate === null || !maturityDate || a.valueBRL === null) return null;
  const gross = projectPrefixed({ value: a.valueBRL, rate, today, maturityDate });
  const invested = investedAmount(a.asset);
  const net =
    purchaseDate && invested !== null
      ? netOfTax({ gross, invested, purchaseDate, maturityDate, taxExempt: taxExempt ?? false })
      : null;
  return { gross, net };
}

export interface MaturityGroup {
  /** "none" = assets without a maturity (e.g. a fixed-income ETF), listed last. */
  bucket: MaturityBucket | "none";
  label: string;
  assets: EvaluatedAsset[];
  valueBRL: number;
  /** Share of the class value (0–1). */
  pct: number;
}

/**
 * The class's assets grouped by maturity bucket, nearest first, each sorted by maturity date.
 * Empty when no asset has a maturity, so classes without bonds keep their flat list.
 */
export function groupByMaturity(
  assets: EvaluatedAsset[],
  classValue: number,
  today: string,
): MaturityGroup[] {
  if (!assets.some((a) => a.asset.maturityDate)) return [];
  const keys = [...MATURITY_BUCKETS, "none"] as const;
  return keys
    .map((bucket) => {
      const list = assets
        .filter((a) => {
          const date = a.asset.maturityDate;
          return bucket === "none" ? !date : !!date && maturityBucket(date, today) === bucket;
        })
        .sort((x, y) => (x.asset.maturityDate ?? "").localeCompare(y.asset.maturityDate ?? ""));
      const valueBRL = list.reduce((sum, a) => sum + (a.valueBRL ?? 0), 0);
      return {
        bucket,
        label: bucket === "none" ? "Sem vencimento" : MATURITY_BUCKET_LABELS[bucket],
        assets: list,
        valueBRL,
        pct: classValue > 0 ? valueBRL / classValue : 0,
      };
    })
    .filter((g) => g.assets.length > 0);
}
