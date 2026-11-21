import type { Asset } from "@/domain/types";
import { assetLogoUrl } from "@/lib/asset-logo";

/**
 * Logo URL to render for an asset (#25), decided on the server: off with
 * QUOTES_PROVIDER=fake, so e2e shows the initials fallback without any
 * external request from the browser.
 */
export function logoUrl(
  asset: Pick<Asset, "ticker" | "type" | "source" | "quoteId">,
): string | null {
  return process.env.QUOTES_PROVIDER === "fake" ? null : assetLogoUrl(asset);
}
