import type { Asset, Currency, PortfolioInput } from "@/domain/types";

const round = (value: number, decimals: number) =>
  Math.round(value * 10 ** decimals) / 10 ** decimals;

export type PurchaseUpdate = Pick<Asset, "quantity" | "averagePrice" | "manualValue">;

/**
 * Applies a purchase to an asset (#11). Manual source: adds quantity × price to
 * `manualValue`. Otherwise adds the quantity and recomputes the weighted average
 * price: (old qty × old avg + qty × price) ÷ new qty. Without a previous
 * average (or position), the price paid becomes the average.
 */
export function applyPurchase(asset: Asset, quantity: number, price: number): PurchaseUpdate {
  if (!(quantity > 0) || !(price > 0))
    throw new Error("Quantidade e preço devem ser maiores que zero");

  if (asset.source === "Manual") {
    return {
      quantity: asset.quantity,
      averagePrice: asset.averagePrice,
      manualValue: round((asset.manualValue ?? 0) + quantity * price, 2),
    };
  }

  const newQuantity = round(asset.quantity + quantity, 8);
  const averagePrice =
    asset.quantity > 0 && asset.averagePrice !== null
      ? (asset.quantity * asset.averagePrice + quantity * price) / newQuantity
      : price;
  return {
    quantity: newQuantity,
    averagePrice: round(averagePrice, 6),
    manualValue: asset.manualValue,
  };
}

/** What the review needs to add any asset: unit price in the asset's own currency. */
export interface RegisterAssetOption {
  id: number;
  ticker: string;
  source: Asset["source"];
  currency: Currency;
  /** Current quote in the asset's currency (1 for Manual); null without a quote. */
  unitPrice: number | null;
}

export function registerAssetOptions(
  portfolio: Pick<PortfolioInput, "assets" | "quotes" | "usdBrl">,
): RegisterAssetOption[] {
  const { usdBrl } = portfolio;
  return portfolio.assets
    .map((asset) => {
      let unitPrice: number | null = null;
      const quote = asset.quoteId ? portfolio.quotes[asset.quoteId] : undefined;
      if (asset.source === "Manual") unitPrice = 1;
      else if (quote && quote.currency === asset.currency) unitPrice = quote.price;
      else if (quote && usdBrl)
        unitPrice = quote.currency === "USD" ? quote.price * usdBrl : quote.price / usdBrl;
      return {
        id: asset.id,
        ticker: asset.ticker,
        source: asset.source,
        currency: asset.currency,
        unitPrice,
      };
    })
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
}
