// Shared contract (#2): domain types used by every issue.
// #28 added Indexer (authorized by that issue).
// Change only through issue #2 — if something is missing, comment on #2.
// #27 added TagField, TagLimit, Portfolio.tagLimits and the tag-limit warnings.
// #38 added the minimum-purchase warnings (and minPurchase on AssetClass/Asset via the schema).
// Imports schema types only (no database code at runtime).
import type {
  answerEnum,
  answers,
  assets,
  classes,
  currencyEnum,
  indexerEnum,
  modeEnum,
  questionnaireEnum,
  questions,
  quotes,
  sourceEnum,
  tagFieldEnum,
  tagLimits,
} from "@/db/schema";

// ---------- Enums ----------
export type Mode = (typeof modeEnum.enumValues)[number];
export type Questionnaire = (typeof questionnaireEnum.enumValues)[number];
export type Source = (typeof sourceEnum.enumValues)[number];
export type Currency = (typeof currencyEnum.enumValues)[number];
export type AnswerValue = (typeof answerEnum.enumValues)[number];
export type Indexer = (typeof indexerEnum.enumValues)[number];
/** Asset column a tag limit applies to: `sector`, `exposure` or the free `tag`. */
export type TagField = (typeof tagFieldEnum.enumValues)[number];

// ---------- Database rows ----------
export type AssetClass = typeof classes.$inferSelect;
export type Asset = typeof assets.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type Answer = typeof answers.$inferSelect;
export type Quote = typeof quotes.$inferSelect;
/** Cap on the share of the portfolio per tag value (#27); `maxPct` is a 0–1 fraction. */
export type TagLimit = typeof tagLimits.$inferSelect;

/** Id of the exchange-rate quote in the `quotes` table. */
export const USDBRL_QUOTE_ID = "USDBRL";

// ---------- Score ----------
export type ScoreOrigin = "answers" | "imported" | "incomplete";

export interface ScoreEvaluation {
  /** Yes − No, the imported score, or null when incomplete. */
  score: number | null;
  /** Number of questionnaire questions still unanswered. */
  missing: number;
  origin: ScoreOrigin;
}

// ---------- Portfolio (input of evaluatePortfolio, output of loadPortfolio) ----------
export interface PortfolioInput {
  classes: AssetClass[];
  assets: Asset[];
  /**
   * Answers per asset (key = assetId), only to the questions of the
   * questionnaire of the asset's current class.
   */
  answersByAsset: Record<number, AnswerValue[]>;
  questionCountByQuestionnaire: Record<Questionnaire, number>;
  /** Quotes by id (= `Asset.quoteId`). Missing = no quote. */
  quotes: Record<string, Quote>;
  /** USD→BRL rate; null if never fetched. */
  usdBrl: number | null;
}

/** Return value of `loadPortfolio()` (#4). */
export interface Portfolio extends PortfolioInput {
  /** Most recent stored quote (to show "updated at"). */
  quotesUpdatedAt: Date | null;
  /** Caps per tag value, for `calculateContribution` and the dashboard (#27). */
  tagLimits: TagLimit[];
}

// ---------- Evaluation (output of evaluatePortfolio, #3) ----------
/** Percentages are 0–1 fractions; deviations too (0.02 = 2 pp). */
export interface EvaluatedAsset {
  asset: Asset;
  /** The asset's class; null if it doesn't exist. */
  assetClass: AssetClass | null;
  /** Price of 1 unit in BRL (already converted); null without quote. Manual: null. */
  priceBRL: number | null;
  /** Position value in BRL; null when the quote/exchange rate is missing. */
  valueBRL: number | null;
  /** Only for questionnaire-mode classes; null in manual mode. */
  score: number | null;
  scoreOrigin: ScoreOrigin | null;
  missing: number;
  /** Effective weight: max(0, score) or manualWeight; 0 if it doesn't accept contributions. */
  weight: number;
  /** acceptsContribution && weight > 0. */
  eligible: boolean;
  idealPctOfClass: number;
  idealPctOfPortfolio: number;
  currentPct: number;
  /** currentPct − idealPctOfPortfolio. */
  deviation: number;
}

export interface EvaluatedClass {
  assetClass: AssetClass;
  valueBRL: number;
  currentPct: number;
  /** currentPct − target. */
  deviation: number;
  weightSum: number;
  eligibleCount: number;
}

export interface PortfolioEvaluation {
  assets: EvaluatedAsset[];
  classes: EvaluatedClass[];
  /** Sum of valueBRL of assets with a known value. */
  totalValue: number;
  usdBrl: number | null;
}

// ---------- Contribution ("aporte": #3, #10, #11) ----------
export interface ContributionInput {
  evaluation: PortfolioEvaluation;
  /** Contribution amount in BRL. */
  amount: number;
  /** Caps per tag value (#27); empty = no cap. */
  limits: TagLimit[];
}

export type ContributionErrorCode =
  | "invalid_amount" // amount ≤ 0
  | "invalid_targets" // targets ≠ 100%
  | "missing_class" // asset without a class
  | "incomplete_questionnaire" // questionnaire asset is incomplete
  | "missing_quote"; // eligible asset without a quote

export type ContributionWarningCode =
  | "class_without_eligible" // class with target > 0 and no eligible asset
  | "no_deficit" // no deficit at all
  | "unverified_score" // N assets using the imported score
  | "tag_over_limit" // a tag already holds more than its cap (its assets get nothing)
  | "tag_limit_reached" // a purchase was trimmed so the tag stays within its cap
  | "tag_limit_leftover" // money kept out by a cap found no other asset in its class
  | "below_min_purchase" // N assets skipped because their purchase was below the minimum (#38)
  | "min_purchase_not_reached"; // no purchase reached a minimum: everything went to the largest deficit

export interface ContributionIssue<C extends string> {
  code: C;
  /** Display-ready text (pt-BR), e.g. "SAUD3: faltam 11 respostas". */
  message: string;
  /** Related asset, if any (to build a link to fix it). */
  assetId?: number;
  ticker?: string;
}

export type ContributionError = ContributionIssue<ContributionErrorCode>;
export type ContributionWarning = ContributionIssue<ContributionWarningCode>;

export interface SuggestedPurchase {
  assetId: number;
  ticker: string;
  classId: number;
  source: Source;
  /** Unit price in BRL. */
  priceBRL: number;
  /** Whole units on B3; up to 6 decimals for other sources. */
  quantity: number;
  /** quantity × priceBRL. */
  value: number;
  pctBefore: number;
  pctAfter: number;
  idealPct: number;
}

export interface ContributionResult {
  /** Non-empty = calculation blocked (purchases is empty). */
  errors: ContributionError[];
  warnings: ContributionWarning[];
  purchases: SuggestedPurchase[];
  invested: number;
  leftover: number;
}
