import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { answers, assets, classes, questions } from "@/db/schema";
import { evaluateScore } from "@/domain/score";
import type {
  AnswerValue,
  Asset,
  AssetClass,
  Question,
  Questionnaire,
  ScoreEvaluation,
} from "@/domain/types";
import { logoUrl } from "@/features/assets/logos";

export interface QuestionnaireAsset {
  asset: Asset;
  className: string;
  classColor: string | null;
  /** Logo next to the ticker (#25). */
  logoUrl: string | null;
  evaluation: ScoreEvaluation;
}

export async function listQuestions(questionnaire: Questionnaire): Promise<Question[]> {
  return db
    .select()
    .from(questions)
    .where(eq(questions.questionnaire, questionnaire))
    .orderBy(asc(questions.sortOrder), asc(questions.id));
}

/** Assets of the classes that use the questionnaire, with their score. */
export async function listQuestionnaireAssets(
  questionnaire: Questionnaire,
): Promise<QuestionnaireAsset[]> {
  const rows = await db
    .select({ asset: assets, className: classes.name, classColor: classes.color })
    .from(assets)
    .innerJoin(classes, eq(classes.id, assets.classId))
    .where(and(eq(classes.mode, "questionnaire"), eq(classes.questionnaire, questionnaire)))
    .orderBy(asc(classes.sortOrder), asc(assets.ticker));
  const questionList = await listQuestions(questionnaire);

  const byAsset = new Map<number, AnswerValue[]>();
  if (rows.length && questionList.length) {
    const answerRows = await db
      .select({ assetId: answers.assetId, answer: answers.answer })
      .from(answers)
      .where(
        and(
          inArray(
            answers.assetId,
            rows.map((r) => r.asset.id),
          ),
          inArray(
            answers.questionId,
            questionList.map((q) => q.id),
          ),
        ),
      );
    for (const { assetId, answer } of answerRows)
      byAsset.set(assetId, [...(byAsset.get(assetId) ?? []), answer]);
  }

  return rows.map(({ asset, className, classColor }) => ({
    asset,
    className,
    classColor,
    logoUrl: logoUrl(asset),
    evaluation: evaluateScore(
      byAsset.get(asset.id) ?? [],
      questionList.length,
      asset.importedScore,
    ),
  }));
}

export interface AssetQuestionnaire {
  asset: Asset;
  assetClass: AssetClass;
  questionnaire: Questionnaire;
  questions: Question[];
  answers: Record<number, AnswerValue>;
}

/** The asset with its class questionnaire and current answers; null if its class has none. */
export async function getAssetQuestionnaire(assetId: number): Promise<AssetQuestionnaire | null> {
  const [row] = await db
    .select({ asset: assets, assetClass: classes })
    .from(assets)
    .innerJoin(classes, eq(classes.id, assets.classId))
    .where(eq(assets.id, assetId));
  const questionnaire =
    row?.assetClass.mode === "questionnaire" ? row.assetClass.questionnaire : null;
  if (!row || !questionnaire) return null;

  const questionList = await listQuestions(questionnaire);
  const answerRows = questionList.length
    ? await db
        .select({ questionId: answers.questionId, answer: answers.answer })
        .from(answers)
        .where(
          and(
            eq(answers.assetId, assetId),
            inArray(
              answers.questionId,
              questionList.map((q) => q.id),
            ),
          ),
        )
    : [];

  return {
    ...row,
    questionnaire,
    questions: questionList,
    answers: Object.fromEntries(answerRows.map((a) => [a.questionId, a.answer])),
  };
}
