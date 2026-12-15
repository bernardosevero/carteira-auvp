import type { Asset } from "@/domain/types";

/**
 * Public AUVP Analítica logo endpoint, checked in the browser: no session
 * needed. It redirects to the real image for every B3 and US asset it knows —
 * stocks, BR/US ETFs, REITs (cdn.asupernova.com.br/stocks/icons/…svg) and FIIs
 * (a sector icon, e.g. /sectors/logistica.svg) — and to a 240×240 PNG
 * placeholder for anything else (BDRs, crypto, unknown tickers).
 */
const AUVP_LOGO_BASE = "https://analitica.auvp.com.br/api/cdn/images/assets";

/** Natural size of the AUVP placeholder; real logos are 56px or 128px SVGs. */
export const AUVP_PLACEHOLDER_SIZE = 240;

/**
 * CoinGecko image paths by coin id (the asset's quoteId). Their URLs carry a
 * numeric id that is not derivable from the coin id, so the common coins are
 * listed here (from /api/v3/coins/markets); other coins show initials.
 */
const COINGECKO_IMAGES: Record<string, string> = {
  bitcoin: "1/small/bitcoin.png",
  ethereum: "279/small/ethereum.png",
  solana: "4128/small/solana.png",
  tether: "325/small/Tether.png",
  binancecoin: "825/small/bnb-icon2_2x.png",
  ripple: "44/small/xrp-symbol-white-128.png",
  "usd-coin": "6319/small/USDC.png",
  cardano: "975/small/cardano.png",
  dogecoin: "5/small/dogecoin.png",
  chainlink: "877/small/Chainlink_Logo_500.png",
  litecoin: "2/small/litecoin.png",
  "avalanche-2": "12559/small/Avalanche_Circle_RedWhite_Trans.png",
};

/**
 * Logo of an asset: AUVP Analítica for B3/US, CoinGecko for listed
 * coins, null for Manual fixed income, investment funds, BDRs (AUVP only has the placeholder)
 * and unknown coins. The caller shows a fallback when it is null.
 */
export function assetLogoUrl(
  asset: Pick<Asset, "ticker" | "type" | "source" | "quoteId">,
): string | null {
  const ticker = encodeURIComponent(asset.ticker.trim().toUpperCase());
  if (!ticker || asset.source === "Manual" || asset.source === "Fund") return null;
  if (asset.source === "Crypto") {
    const path = COINGECKO_IMAGES[asset.quoteId?.trim().toLowerCase() ?? ""];
    return path ? `https://coin-images.coingecko.com/coins/images/${path}` : null;
  }
  if (asset.type.toUpperCase().includes("BDR")) return null;
  return `${AUVP_LOGO_BASE}/${ticker}.svg`;
}

/** First two letters of the ticker for the fallback ("WEGE3" → "WE", "O" → "O"). */
export function tickerInitials(ticker: string): string {
  const letters = ticker
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  return (letters || ticker.trim().toUpperCase()).slice(0, 2);
}
