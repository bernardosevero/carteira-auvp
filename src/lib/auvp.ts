import type { Asset } from "@/domain/types";

const BASE = "https://analitica.auvp.com.br";

/**
 * AUVP Analítica detail page of an asset, derived from its type/source.
 * Routes checked in the browser: /acoes, /fiis (also Fiagro), /etfs (BR and
 * US, including VNQ), /reits and /stocks. BDRs have no page (404), and crypto,
 * investment funds and Manual fixed income are not covered, so they get no link.
 */
export function auvpAnalyticsUrl(asset: Pick<Asset, "ticker" | "type" | "source">): string | null {
  const type = asset.type.toUpperCase();
  const ticker = encodeURIComponent(asset.ticker.trim().toUpperCase());
  if (!ticker || ["Crypto", "Fund", "Manual"].includes(asset.source) || type.includes("BDR"))
    return null;

  if (type.includes("ETF")) return `${BASE}/etfs/${ticker}`;
  if (type.includes("REIT")) return `${BASE}/reits/${ticker}`;
  if (asset.source === "US") return `${BASE}/stocks/${ticker}`;
  if (type.includes("FII") || type.includes("FIAGRO")) return `${BASE}/fiis/${ticker}`;
  return `${BASE}/acoes/${ticker}`;
}
