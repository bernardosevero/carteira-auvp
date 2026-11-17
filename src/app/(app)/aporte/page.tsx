import { ContributionForm } from "@/features/contribution/contribution-form";
import { ContributionPlan } from "@/features/contribution/contribution-plan";
import { suggestContribution } from "@/features/contribution/queries";
import { parseDecimal } from "@/lib/format";

/** Amount used when the page opens without ?valor= (#18): calculated right away, editable. */
const DEFAULT_AMOUNT = "2.500";

export default async function ContributionPage({ searchParams }: PageProps<"/aporte">) {
  const { valor } = await searchParams;
  const text = typeof valor === "string" ? valor : DEFAULT_AMOUNT;
  const suggestion = await suggestContribution(parseDecimal(text));

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold">Aporte</h1>
      <ContributionForm key={`form-${text}`} defaultValue={text} />
      <ContributionPlan key={`plan-${text}`} suggestion={suggestion} />
    </section>
  );
}
