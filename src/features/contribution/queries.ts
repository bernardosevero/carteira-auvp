import { evaluatePortfolio } from "@/domain/allocation";
import { calculateContribution } from "@/domain/contribution";
import type { AssetClass, ContributionResult } from "@/domain/types";
import { logoUrl } from "@/features/assets/logos";
import { loadPortfolio } from "@/server/portfolio";
import { registerAssetOptions, type RegisterAssetOption } from "./register-calc";

export interface ContributionSuggestion {
  amount: number;
  result: ContributionResult;
  /** Name and color of each class, for the purchase chips. */
  classes: Record<number, Pick<AssetClass, "name" | "color">>;
  /** For the per-line "Registrar" (#11, #24): every asset with its price in its own currency. */
  assetOptions: RegisterAssetOption[];
  /** Logo of each asset (key = assetId), next to the purchase ticker (#25). */
  logos: Record<number, string | null>;
}

/** calculateContribution(evaluatePortfolio(loadPortfolio()), amount, tag limits); writes nothing. */
export async function suggestContribution(amount: number): Promise<ContributionSuggestion> {
  const portfolio = await loadPortfolio();
  return {
    amount,
    result: calculateContribution(evaluatePortfolio(portfolio), amount, portfolio.tagLimits),
    classes: Object.fromEntries(
      portfolio.classes.map((c) => [c.id, { name: c.name, color: c.color }]),
    ),
    assetOptions: registerAssetOptions(portfolio),
    logos: Object.fromEntries(portfolio.assets.map((a) => [a.id, logoUrl(a)])),
  };
}
