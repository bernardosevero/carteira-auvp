import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuvpLink } from "@/components/asset-chips";
import { AnswerForm } from "@/features/questionnaire/answer-form";
import { getAssetQuestionnaire } from "@/features/questionnaire/queries";

export default async function AssetQuestionnairePage({
  params,
}: PageProps<"/questionario/[assetId]">) {
  const id = Number((await params).assetId);
  const data = Number.isInteger(id) ? await getAssetQuestionnaire(id) : null;
  if (!data) notFound();

  return (
    <section className="flex flex-col gap-4">
      <Link
        href={`/questionario?q=${data.questionnaire}`}
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" /> Voltar ao questionário
      </Link>
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">{data.asset.ticker}</h1>
          <AuvpLink asset={data.asset} />
        </div>
        <p className="text-sm text-muted-foreground">{data.assetClass.name}</p>
      </div>
      <AnswerForm key={data.asset.id} data={data} />
    </section>
  );
}
