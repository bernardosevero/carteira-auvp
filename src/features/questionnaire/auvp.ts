import { suggestAnswers } from "@/domain/auvp-answers";
import { auvp } from "@/server/auvp";
import { fetchAnalytics } from "@/server/auvp/analytics";
import type { AssetQuestionnaire } from "./queries";
import type { AssetSuggestions } from "./schema";

/** Fetches Analítica and builds the preview rows (current answer × suggestion) for one asset (#26). */
export async function suggestForAsset(
  data: AssetQuestionnaire,
  now: Date,
): Promise<AssetSuggestions> {
  const base = { assetId: data.asset.id, ticker: data.asset.ticker, rows: [] };
  const analytics = await fetchAnalytics(auvp(), data.asset.ticker, now);
  if (!analytics) return { ...base, note: "A AUVP não encontrou este ativo." };
  const criterion = new Map(data.questions.map((q) => [q.id, q.criterion]));
  const rows = suggestAnswers(data.questions, analytics).map((s) => ({
    ...s,
    criterion: criterion.get(s.questionId)!,
    current: data.answers[s.questionId] ?? null,
  }));
  return rows.length
    ? { ...base, rows }
    : { ...base, note: "Nenhuma pergunta objetiva para sugerir." };
}
