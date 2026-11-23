import type { AnswerValue, Question, Questionnaire } from "./types";

// Suggested questionnaire answers from AUVP Analítica data (#26, option b of docs/auvp-import.md).
// Only objective criteria get a suggestion; subjective ones ("boa gestão?", "líder do setor?") stay manual.
// The threshold of each rule is the first number in the question text, so editing the question
// ("ROE maior que 10%?") changes the rule; the default applies when the text has no number.

/** One year of Analítica indicators (`/api/balance`); null when AUVP has no value ("---"). */
export interface AuvpYear {
  year: number;
  /** Percentages as AUVP shows them: 31.41 = 31,41%. */
  roe: number | null;
  netDebtToEbitda: number | null;
  /** In the asset's currency (BRL for B3). */
  marketCap: number | null;
  revenueCagr5y: number | null;
  earningsCagr5y: number | null;
  priceToBook: number | null;
}

/** Dividends of one full calendar year (`/api/dividends`). */
export interface AuvpDividendYear {
  year: number;
  /** Per share, in the asset's currency. */
  total: number;
  /** Distinct months with a payment declared (data-com). */
  paymentMonths: number;
}

/** Analítica data already normalized by `src/server/auvp/analytics.ts`. */
export interface AuvpAssetData {
  ticker: string;
  isFund: boolean;
  /** Oldest first; the last one is the current year (last 12 months). */
  years: AuvpYear[];
  /** Full calendar years only, oldest first. */
  dividendYears: AuvpDividendYear[];
}

export interface AnswerSuggestion {
  questionId: number;
  answer: AnswerValue;
  /** pt-BR, shown in the preview: "ROE acima de 5% em 5 de 5 anos (2022–2026)". */
  evidence: string;
}

type Verdict = { answer: AnswerValue; evidence: string } | null;

export interface AuvpRule {
  questionnaire: Questionnaire;
  /** Matched against the question's criterion, ignoring case and accents. */
  criterion: string;
  defaultThreshold: number;
  evaluate: (data: AuvpAssetData, threshold: number) => Verdict;
}

/** Years looked at by the "last 5 years" rules. */
const WINDOW = 5;
/** Fewer years than this with a value → no suggestion. */
const MIN_YEARS = 3;
/** A FII pays "consistently" in a year when it declared income in at least this many months. */
const MONTHS_FOR_CONSISTENT_YEAR = 10;

export const AUVP_RULES: AuvpRule[] = [
  {
    questionnaire: "stocks",
    criterion: "ROE",
    defaultThreshold: 5,
    // Above the threshold in at least 4 of the last 5 years.
    evaluate: (data, t) => {
      const values = lastValues(data.years, (y) => y.roe);
      if (values.length < MIN_YEARS) return null;
      const above = values.filter((v) => v.value > t).length;
      const needed = Math.ceil(values.length * 0.8);
      const average = values.reduce((sum, v) => sum + v.value, 0) / values.length;
      return {
        answer: above >= needed ? "yes" : "no",
        evidence: `ROE acima de ${num(t)}% em ${above} de ${values.length} anos (${span(values)}); média ${num(average)}%`,
      };
    },
  },
  {
    questionnaire: "stocks",
    criterion: "CAGR",
    defaultThreshold: 5,
    // Revenue OR earnings 5-year CAGR above the threshold, latest year with data.
    evaluate: (data, t) => {
      const latest = [...data.years]
        .reverse()
        .find((y) => y.revenueCagr5y !== null || y.earningsCagr5y !== null);
      if (!latest) return null;
      const growing = [latest.revenueCagr5y, latest.earningsCagr5y].some(
        (v) => v !== null && v > t,
      );
      return {
        answer: growing ? "yes" : "no",
        evidence: `CAGR 5 anos (${latest.year}): receita ${pct(latest.revenueCagr5y)}, lucro ${pct(latest.earningsCagr5y)} ${growing ? ">" : "≤"} ${num(t)}%`,
      };
    },
  },
  {
    questionnaire: "stocks",
    criterion: "DIVIDENDOS",
    defaultThreshold: 4,
    // A payment history: paid something in at least 4 of the last 5 full years.
    evaluate: (data, t) => {
      const years = data.dividendYears.slice(-WINDOW);
      if (years.length === 0) return null;
      const paid = years.filter((y) => y.total > 0).length;
      const needed = Math.min(Math.round(t), years.length);
      return {
        answer: paid >= needed ? "yes" : "no",
        evidence: `Pagou proventos em ${paid} de ${years.length} anos (${span(years)})`,
      };
    },
  },
  {
    questionnaire: "stocks",
    criterion: "TAMANHO",
    // "Is it a large company?" has no number: R$ 10 bi of market value as the cut.
    defaultThreshold: 10,
    evaluate: (data, t) => {
      const latest = [...data.years].reverse().find((y) => y.marketCap !== null);
      if (!latest?.marketCap) return null;
      const billions = latest.marketCap / 1e9;
      return {
        answer: billions >= t ? "yes" : "no",
        evidence: `Valor de mercado R$ ${num(billions)} bi (${latest.year}) ${billions >= t ? "≥" : "<"} R$ ${num(t)} bi`,
      };
    },
  },
  {
    questionnaire: "stocks",
    criterion: "POUCO ENDIVIDADA",
    defaultThreshold: 2,
    // Net debt/EBITDA below the threshold in every one of the last 5 years.
    evaluate: (data, t) => {
      const values = lastValues(data.years, (y) => y.netDebtToEbitda);
      if (values.length < MIN_YEARS) return null;
      const worst = Math.max(...values.map((v) => v.value));
      return {
        answer: worst < t ? "yes" : "no",
        evidence: `Dív. líquida/EBITDA máxima ${num(worst, 2)} em ${span(values)} ${worst < t ? "<" : "≥"} ${num(t)}`,
      };
    },
  },
  {
    questionnaire: "real_estate",
    criterion: "P/VP",
    defaultThreshold: 1,
    evaluate: (data, t) => {
      const latest = [...data.years].reverse().find((y) => y.priceToBook !== null);
      if (latest?.priceToBook == null) return null;
      const below = latest.priceToBook < t;
      return {
        answer: below ? "yes" : "no",
        evidence: `P/VP ${num(latest.priceToBook, 2)} (${latest.year}) ${below ? "<" : "≥"} ${num(t)}`,
      };
    },
  },
  {
    questionnaire: "real_estate",
    criterion: "DIVIDENDOS",
    defaultThreshold: 4,
    // Consistent payer: income in ≥ 10 months of each of the last 4 full years.
    evaluate: (data, t) => {
      const count = Math.max(1, Math.round(t));
      if (data.dividendYears.length === 0) return null;
      const years = data.dividendYears.slice(-count);
      const consistent = years.filter((y) => y.paymentMonths >= MONTHS_FOR_CONSISTENT_YEAR).length;
      return {
        answer: consistent === count ? "yes" : "no",
        evidence: `Rendimentos em ${MONTHS_FOR_CONSISTENT_YEAR}+ meses em ${consistent} de ${count} anos (${span(years)})`,
      };
    },
  },
];

/** Suggestions for the questions an objective rule covers; the others are left out. */
export function suggestAnswers(
  questions: Pick<Question, "id" | "questionnaire" | "criterion" | "text">[],
  data: AuvpAssetData,
): AnswerSuggestion[] {
  const suggestions: AnswerSuggestion[] = [];
  for (const question of questions) {
    const rule = AUVP_RULES.find(
      (r) =>
        r.questionnaire === question.questionnaire &&
        normalize(r.criterion) === normalize(question.criterion),
    );
    const verdict = rule?.evaluate(data, thresholdFrom(question.text, rule.defaultThreshold));
    if (verdict) suggestions.push({ questionId: question.id, ...verdict });
  }
  return suggestions;
}

/** First number in the question text ("maior que 5%" → 5, "P/VP 1,5" → 1.5), else the fallback. */
export function thresholdFrom(text: string, fallback: number): number {
  const match = text.match(/\d+(?:,\d+)?/);
  return match ? Number(match[0].replace(",", ".")) : fallback;
}

const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toUpperCase();

function lastValues(years: AuvpYear[], pick: (y: AuvpYear) => number | null) {
  return years
    .map((y) => ({ year: y.year, value: pick(y) }))
    .filter((v): v is { year: number; value: number } => v.value !== null)
    .slice(-WINDOW);
}

const span = (years: { year: number }[]) =>
  years.length === 1 ? `${years[0].year}` : `${years[0].year}–${years[years.length - 1].year}`;

const num = (n: number, maxDecimals = 1) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: maxDecimals }).replace("-", "−");

const pct = (n: number | null) => (n === null ? "—" : `${num(n)}%`);
