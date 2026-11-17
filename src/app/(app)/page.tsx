import { evaluatePortfolio } from "@/domain/allocation";
import { AllocationDashboard } from "@/features/allocation/allocation-dashboard";
import { loadPortfolio } from "@/server/portfolio";

export default async function AllocationPage() {
  const portfolio = await loadPortfolio();
  return (
    <AllocationDashboard
      evaluation={evaluatePortfolio(portfolio)}
      quotesUpdatedAt={portfolio.quotesUpdatedAt}
      tagLimits={portfolio.tagLimits}
    />
  );
}
