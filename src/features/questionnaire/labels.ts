import type { Questionnaire, ScoreOrigin } from "@/domain/types";

export const ORIGIN_LABELS: Record<ScoreOrigin, string> = {
  answers: "respostas",
  imported: "importada (não verificada)",
  incomplete: "incompleta",
};

export const QUESTIONNAIRE_TABS: { value: Questionnaire; label: string }[] = [
  { value: "stocks", label: "Ações" },
  { value: "real_estate", label: "FIIs" },
];

export const isQuestionnaire = (value: unknown): value is Questionnaire =>
  value === "stocks" || value === "real_estate";
