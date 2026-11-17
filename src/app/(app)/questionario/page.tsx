import { isQuestionnaire } from "@/features/questionnaire/labels";
import { listQuestionnaireAssets } from "@/features/questionnaire/queries";
import { QuestionnaireOverview } from "@/features/questionnaire/questionnaire-overview";

export default async function QuestionnairePage({ searchParams }: PageProps<"/questionario">) {
  const { q } = await searchParams;
  const [stocks, realEstate] = await Promise.all([
    listQuestionnaireAssets("stocks"),
    listQuestionnaireAssets("real_estate"),
  ]);
  return (
    <QuestionnaireOverview
      lists={{ stocks, real_estate: realEstate }}
      initialTab={isQuestionnaire(q) ? q : "stocks"}
    />
  );
}
