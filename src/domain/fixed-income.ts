// Fixed income (#28): maturity buckets, projected value of prefixed bonds and the
// regressive income tax. Dates are "YYYY-MM-DD" strings (the `date` columns) and
// `today` is always passed in, so every rule is deterministic.

/**
 * Day-count convention: **calendar days / 365**. The market uses business days / 252,
 * which needs a holiday calendar; calendar days keep the projection hand-checkable and
 * differ by a fraction of a percent over a few years. Used everywhere in this file.
 */
export const DAYS_PER_YEAR = 365;

/** Calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Same day `years` later; ISO strings compare correctly as text (a Feb 29 limit still sorts right). */
function addYears(date: string, years: number): string {
  return `${Number(date.slice(0, 4)) + years}${date.slice(4)}`;
}

export type MaturityBucket = "matured" | "up_to_1y" | "1_to_3y" | "3_to_5y" | "over_5y";

/** Display order, nearest maturity first. */
export const MATURITY_BUCKETS: MaturityBucket[] = [
  "matured",
  "up_to_1y",
  "1_to_3y",
  "3_to_5y",
  "over_5y",
];

export const MATURITY_BUCKET_LABELS: Record<MaturityBucket, string> = {
  matured: "Vencido",
  up_to_1y: "Até 1 ano",
  "1_to_3y": "1–3 anos",
  "3_to_5y": "3–5 anos",
  over_5y: "Mais de 5 anos",
};

/** A bond maturing today is not matured yet: it still pays out today. */
export function maturityBucket(maturityDate: string, today: string): MaturityBucket {
  if (maturityDate < today) return "matured";
  if (maturityDate <= addYears(today, 1)) return "up_to_1y";
  if (maturityDate <= addYears(today, 3)) return "1_to_3y";
  if (maturityDate <= addYears(today, 5)) return "3_to_5y";
  return "over_5y";
}

/**
 * Gross value at maturity of a prefixed bond: `value × (1 + rate)^(days / 365)`, from the
 * current value (`manualValue`) and the remaining calendar days. Matured or maturing today
 * → the current value.
 */
export function projectPrefixed({
  value,
  rate,
  today,
  maturityDate,
}: {
  value: number;
  /** Annual rate as a fraction (0.12 = 12% a.a.). */
  rate: number;
  today: string;
  maturityDate: string;
}): number {
  const days = Math.max(0, daysBetween(today, maturityDate));
  return value * (1 + rate) ** (days / DAYS_PER_YEAR);
}

/** Regressive income tax on fixed income, by days from application to redemption. */
export function incomeTaxRate(purchaseDate: string, maturityDate: string): number {
  const days = daysBetween(purchaseDate, maturityDate);
  if (days <= 180) return 0.225;
  if (days <= 360) return 0.2;
  if (days <= 720) return 0.175;
  return 0.15;
}

/**
 * Value at maturity net of income tax: the tax applies to the gain (`gross − invested`) at the
 * bracket of the whole holding period (purchase → maturity). Exempt bonds and losses pay nothing.
 */
export function netOfTax({
  gross,
  invested,
  purchaseDate,
  maturityDate,
  taxExempt,
}: {
  gross: number;
  /** Amount originally applied. */
  invested: number;
  purchaseDate: string;
  maturityDate: string;
  taxExempt: boolean;
}): number {
  const gain = gross - invested;
  if (taxExempt || gain <= 0) return gross;
  return gross - gain * incomeTaxRate(purchaseDate, maturityDate);
}

/** Suggested `taxExempt` for a new asset from its type/ticker: LCA, LCI, CRI, CRA, incentivized debentures. */
export function defaultTaxExempt(...texts: (string | null | undefined)[]): boolean {
  return texts.some((t) => !!t && (/\b(LCA|LCI|CRI|CRA)\b/i.test(t) || /incentivad/i.test(t)));
}
