import { isQuestionnaire } from "@/features/questionnaire/labels";
import { listQuestions } from "@/features/questionnaire/queries";
import { QuestionManager } from "@/features/questionnaire/question-manager";

export default async function QuestionsPage({
  searchParams,
}: PageProps<"/questionario/perguntas">) {
  const { q } = await searchParams;
  const questionnaire = isQuestionnaire(q) ? q : "stocks";
  return (
    <QuestionManager
      key={questionnaire}
      questionnaire={questionnaire}
      questions={await listQuestions(questionnaire)}
    />
  );
}
