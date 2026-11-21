// Builders for domain tests (no database).
import type { Asset, AssetClass, PortfolioInput, Quote, TagField, TagLimit } from "./types";

let nextId = 1;

export function makeClass(
  overrides: Partial<AssetClass> & Pick<AssetClass, "name" | "target">,
): AssetClass {
  const id = overrides.id ?? nextId++;
  return {
    id,
    mode: "manual",
    questionnaire: null,
    sortOrder: id,
    color: null,
    minPurchase: null,
    ...overrides,
  };
}

export function makeAsset(overrides: Partial<Asset> & Pick<Asset, "ticker" | "classId">): Asset {
  return {
    id: nextId++,
    description: null,
    type: "Ação BR",
    source: "B3",
    quoteId: overrides.ticker,
    currency: "BRL",
    quantity: 0,
    averagePrice: null,
    manualValue: null,
    manualWeight: null,
    acceptsContribution: true,
    tag: null,
    sector: null,
    exposure: null,
    importedScore: null,
    maturityDate: null,
    purchaseDate: null,
    indexer: null,
    rate: null,
    taxExempt: null,
    minPurchase: null,
    ...overrides,
  };
}

export function makeQuote(id: string, price: number, currency: Quote["currency"] = "BRL"): Quote {
  return {
    id,
    price,
    currency,
    provider: "fake",
    updatedAt: new Date("2026-01-01T00:00:00Z"),
    status: "ok",
  };
}

export function makeTagLimit(field: TagField, value: string, maxPct: number): TagLimit {
  return { id: nextId++, field, value, maxPct };
}

export function makeInput(
  overrides: Partial<PortfolioInput> & Pick<PortfolioInput, "classes" | "assets">,
): PortfolioInput {
  return {
    answersByAsset: {},
    questionCountByQuestionnaire: { stocks: 11, real_estate: 6 },
    quotes: {},
    usdBrl: 5,
    ...overrides,
  };
}
