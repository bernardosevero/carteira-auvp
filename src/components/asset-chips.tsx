import { ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { Asset } from "@/domain/types";
import { auvpAnalyticsUrl } from "@/lib/auvp";
import { cn } from "@/lib/utils";

/** Neutral color for classes without one. */
const FALLBACK_COLOR = "var(--muted-foreground)";

/** Small round swatch of a class color. */
export function ClassDot({ color, className }: { color: string | null; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2.5 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color ?? FALLBACK_COLOR }}
    />
  );
}

/** Class name chip tinted with the class color (text keeps the theme foreground for contrast). */
export function ClassBadge({ name, color }: { name: string; color: string | null }) {
  const c = color ?? FALLBACK_COLOR;
  return (
    <Badge
      variant="outline"
      data-testid="class-badge"
      style={{ borderColor: c, backgroundColor: `color-mix(in oklab, ${c} 14%, transparent)` }}
    >
      <ClassDot color={color} className="size-2" />
      {name}
    </Badge>
  );
}

/** Sector, exposure and free tag of an asset, in that order. */
export function AssetTags({ asset }: { asset: Pick<Asset, "sector" | "exposure" | "tag"> }) {
  const tags = [asset.sector, asset.exposure, asset.tag].filter((t): t is string => !!t);
  return tags.map((t) => (
    <Badge key={t} variant="secondary" data-testid="asset-tag">
      {t}
    </Badge>
  ));
}

/** External link to the asset's AUVP Analítica page; nothing when there is none. */
export function AuvpLink({
  asset,
  className,
}: {
  asset: Pick<Asset, "ticker" | "type" | "source">;
  className?: string;
}) {
  const href = auvpAnalyticsUrl(asset);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      // The row already names the ticker; keeping it out of the label also keeps
      // "link named ITSA4" unambiguous for the row link itself.
      aria-label="AUVP Analítica"
      title={`${asset.ticker} na AUVP Analítica`}
      data-testid="auvp-link"
      className={cn(
        "inline-flex text-muted-foreground transition-colors hover:text-foreground",
        className,
      )}
    >
      <ExternalLink className="size-3.5" />
    </a>
  );
}
