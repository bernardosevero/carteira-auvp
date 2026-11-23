"use server";

import { and, asc, eq, inArray, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { answers, assets, questions } from "@/db/schema";
import type { AnswerValue, Questionnaire } from "@/domain/types";
import { requireUser } from "@/server/auth/session";
import { suggestForAsset } from "./auvp";
import { auvpErrorMessage, isSessionError } from "./auvp-messages";
import { isQuestionnaire } from "./labels";
import { getAssetQuestionnaire, listQuestionnaireAssets } from "./queries";
import {
  answersSchema,
  auvpAnswersSchema,
  importedScoreSchema,
  questionFormSchema,
  type ActionResult,
  type AssetSuggestions,
  type QuestionFormInput,
  type SuggestionsResult,
} from "./schema";

const done = (): ActionResult => {
  revalidatePath("/", "layout");
  return { ok: true };
};

/** Replaces the asset's answers to its class questionnaire (unanswered questions are cleared). */
export async function saveAnswers(
  assetId: number,
  input: Record<string, AnswerValue>,
): Promise<ActionResult> {
  await requireUser();
  const parsed = answersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Respostas inválidas" };
  const data = await getAssetQuestionnaire(assetId);
  if (!data) return { ok: false, error: "Ativo sem questionário" };

  const questionIds = data.questions.map((q) => q.id);
  const rows = Object.entries(parsed.data)
    .map(([questionId, answer]) => ({ assetId, questionId: Number(questionId), answer }))
    .filter((r) => questionIds.includes(r.questionId));

  await db.transaction(async (tx) => {
    if (questionIds.length) {
      await tx
        .delete(answers)
        .where(and(eq(answers.assetId, assetId), inArray(answers.questionId, questionIds)));
    }
    if (rows.length) await tx.insert(answers).values(rows);
  });
  return done();
}

/** Preview of the AUVP suggestions for one asset (#26); nothing is saved. */
export async function previewAuvpSuggestions(assetId: number): Promise<SuggestionsResult> {
  await requireUser();
  const data = await getAssetQuestionnaire(assetId);
  if (!data) return { ok: false, error: "Ativo sem questionário" };
  try {
    return { ok: true, assets: [await suggestForAsset(data, new Date())] };
  } catch (error) {
    return { ok: false, error: auvpErrorMessage(error) };
  }
}

/**
 * Preview for every asset of the questionnaire with unanswered questions, one at a time
 * (one user's volume on the Analítica). A session error stops it; other errors become a note.
 */
export async function previewAuvpSuggestionsForIncomplete(
  questionnaire: Questionnaire,
): Promise<SuggestionsResult> {
  await requireUser();
  if (!isQuestionnaire(questionnaire)) return { ok: false, error: "Questionário inválido" };
  const incomplete = (await listQuestionnaireAssets(questionnaire)).filter(
    (a) => a.evaluation.missing > 0,
  );
  const now = new Date();
  const result: AssetSuggestions[] = [];
  for (const { asset } of incomplete) {
    const data = await getAssetQuestionnaire(asset.id);
    if (!data) continue;
    try {
      result.push(await suggestForAsset(data, now));
    } catch (error) {
      if (isSessionError(error)) return { ok: false, error: auvpErrorMessage(error) };
      result.push({
        assetId: asset.id,
        ticker: asset.ticker,
        rows: [],
        note: auvpErrorMessage(error),
      });
    }
  }
  return { ok: true, assets: result };
}

/** Saves only the rows ticked in the preview; other answers of the asset stay as they are. */
export async function applyAuvpAnswers(
  input: Record<string, Record<string, AnswerValue>>,
): Promise<ActionResult> {
  await requireUser();
  const parsed = auvpAnswersSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Respostas inválidas" };

  const rows: { assetId: number; questionId: number; answer: AnswerValue }[] = [];
  for (const [assetKey, picked] of Object.entries(parsed.data)) {
    const data = await getAssetQuestionnaire(Number(assetKey));
    if (!data) return { ok: false, error: "Ativo sem questionário" };
    const questionIds = new Set(data.questions.map((q) => q.id));
    for (const [questionKey, answer] of Object.entries(picked)) {
      if (questionIds.has(Number(questionKey)))
        rows.push({ assetId: data.asset.id, questionId: Number(questionKey), answer });
    }
  }
  if (rows.length) {
    await db
      .insert(answers)
      .values(rows)
      .onConflictDoUpdate({
        target: [answers.assetId, answers.questionId],
        set: { answer: sql`excluded.answer` },
      });
  }
  return done();
}

export async function saveImportedScore(assetId: number, input: string): Promise<ActionResult> {
  await requireUser();
  const parsed = importedScoreSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await db.update(assets).set({ importedScore: parsed.data }).where(eq(assets.id, assetId));
  return done();
}

export async function createQuestion(
  questionnaire: Questionnaire,
  input: QuestionFormInput,
): Promise<ActionResult> {
  await requireUser();
  const parsed = questionFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  if (!isQuestionnaire(questionnaire)) return { ok: false, error: "Questionário inválido" };
  const [{ last }] = await db
    .select({ last: max(questions.sortOrder) })
    .from(questions)
    .where(eq(questions.questionnaire, questionnaire));
  await db.insert(questions).values({ ...parsed.data, questionnaire, sortOrder: (last ?? 0) + 1 });
  return done();
}

export async function updateQuestion(id: number, input: QuestionFormInput): Promise<ActionResult> {
  await requireUser();
  const parsed = questionFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  await db.update(questions).set(parsed.data).where(eq(questions.id, id));
  return done();
}

/** Swaps the question with its neighbour (renumbering the whole questionnaire). */
export async function moveQuestion(id: number, direction: "up" | "down"): Promise<ActionResult> {
  await requireUser();
  await db.transaction(async (tx) => {
    const [question] = await tx.select().from(questions).where(eq(questions.id, id));
    if (!question) return;
    const list = await tx
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.questionnaire, question.questionnaire))
      .orderBy(asc(questions.sortOrder), asc(questions.id));
    const from = list.findIndex((q) => q.id === id);
    const to = direction === "up" ? from - 1 : from + 1;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    for (const [i, q] of list.entries()) {
      await tx
        .update(questions)
        .set({ sortOrder: i + 1 })
        .where(eq(questions.id, q.id));
    }
  });
  return done();
}

/** Deletes the question and every answer to it (scores change). */
export async function deleteQuestion(id: number): Promise<ActionResult> {
  await requireUser();
  await db.delete(questions).where(eq(questions.id, id));
  return done();
}
