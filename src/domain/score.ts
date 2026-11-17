import type { AnswerValue, ScoreEvaluation } from "./types";

/**
 * Score of an asset in a questionnaire-mode class (#1):
 * - every question answered → Yes − No (origin "answers");
 * - otherwise, the imported (AUVP) score, "unverified" (origin "imported");
 * - neither → "incomplete" (blocks the contribution).
 */
export function evaluateScore(
  answers: readonly AnswerValue[],
  questionCount: number,
  importedScore: number | null,
): ScoreEvaluation {
  const missing = Math.max(0, questionCount - answers.length);

  if (missing === 0) {
    const yes = answers.filter((a) => a === "yes").length;
    return { score: yes - (answers.length - yes), missing, origin: "answers" };
  }
  if (importedScore !== null) {
    return { score: importedScore, missing, origin: "imported" };
  }
  return { score: null, missing, origin: "incomplete" };
}
