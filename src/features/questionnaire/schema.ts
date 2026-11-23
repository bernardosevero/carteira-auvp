import { z } from "zod";
import type { AnswerValue } from "@/domain/types";
import { parseDecimal } from "@/lib/format";

export const answersSchema = z.record(z.string().regex(/^\d+$/), z.enum(["yes", "no"]));

export const importedScoreSchema = z
  .string()
  .transform((s) => (s.trim() === "" ? null : parseDecimal(s)))
  .pipe(z.number({ error: "Número inválido" }).int("A nota deve ser inteira").nullable());

export const questionFormSchema = z.object({
  criterion: z.string().trim().min(1, "Informe o critério"),
  text: z.string().trim().min(1, "Informe o texto da pergunta"),
});
export type QuestionFormInput = z.input<typeof questionFormSchema>;

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Answers picked in the AUVP preview, by asset id then question id (#26). */
export const auvpAnswersSchema = z.record(z.string().regex(/^\d+$/), answersSchema);

export interface SuggestionRow {
  questionId: number;
  criterion: string;
  current: AnswerValue | null;
  answer: AnswerValue;
  evidence: string;
}

export interface AssetSuggestions {
  assetId: number;
  ticker: string;
  rows: SuggestionRow[];
  /** Why there is nothing to suggest, or the error for this asset in the bulk preview. */
  note?: string;
}

export type SuggestionsResult =
  { ok: true; assets: AssetSuggestions[] } | { ok: false; error: string };
