import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { answers, assets, classes, questions, tagLimits } from "@/db/schema";
import {
  USDBRL_QUOTE_ID,
  type AnswerValue,
  type Portfolio,
  type Questionnaire,
} from "@/domain/types";
import { getQuotesFor, quoteRequestsFor } from "./quotes";

/**
 * Gathers everything `evaluatePortfolio` needs: classes, assets, answers (only
 * to the questionnaire of each asset's current class), question counts and
 * quotes (refetched when older than 15 minutes), plus the tag limits for
 * `calculateContribution` (#27). No calculation here.
 */
export async function loadPortfolio(): Promise<Portfolio> {
  const [classRows, assetRows, answerRows, questionCounts, limitRows] = await Promise.all([
    db.select().from(classes).orderBy(asc(classes.sortOrder), asc(classes.id)),
    db.select().from(assets).orderBy(asc(assets.ticker)),
    db
      .select({ assetId: answers.assetId, answer: answers.answer })
      .from(answers)
      .innerJoin(questions, eq(questions.id, answers.questionId))
      .innerJoin(assets, eq(assets.id, answers.assetId))
      .innerJoin(
        classes,
        and(eq(classes.id, assets.classId), eq(classes.questionnaire, questions.questionnaire)),
      ),
    db
      .select({ questionnaire: questions.questionnaire, count: sql<number>`count(*)::int` })
      .from(questions)
      .groupBy(questions.questionnaire),
    db.select().from(tagLimits).orderBy(asc(tagLimits.field), asc(tagLimits.value)),
  ]);

  const answersByAsset: Record<number, AnswerValue[]> = {};
  for (const { assetId, answer } of answerRows) (answersByAsset[assetId] ??= []).push(answer);

  const questionCountByQuestionnaire: Record<Questionnaire, number> = { stocks: 0, real_estate: 0 };
  for (const { questionnaire, count } of questionCounts)
    questionCountByQuestionnaire[questionnaire] = count;

  const quotes = await getQuotesFor(quoteRequestsFor(assetRows));
  const updatedTimes = Object.values(quotes).map((q) => q.updatedAt.getTime());

  return {
    classes: classRows,
    assets: assetRows,
    answersByAsset,
    questionCountByQuestionnaire,
    quotes,
    usdBrl: quotes[USDBRL_QUOTE_ID]?.price ?? null,
    quotesUpdatedAt: updatedTimes.length ? new Date(Math.max(...updatedTimes)) : null,
    tagLimits: limitRows,
  };
}
