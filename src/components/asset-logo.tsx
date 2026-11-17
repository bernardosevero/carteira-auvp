"use client";

import { Landmark } from "lucide-react";
import { useCallback, useState } from "react";
import { AUVP_PLACEHOLDER_SIZE, tickerInitials } from "@/lib/asset-logo";
import { cn } from "@/lib/utils";

/** Neutral color for classes without one (same as the class chips). */
const FALLBACK_COLOR = "var(--muted-foreground)";

type State = "loading" | "image" | "fallback";

/**
 * Round logo next to a ticker (#25). The initials on the class color always
 * render underneath; the image only covers them once it has loaded and is not
 * the AUVP placeholder, so a missing, failing or placeholder logo shows the
 * initials. `src` is null for Manual assets (generic fixed-income icon), assets
 * without a known logo, and in e2e (no network).
 */
export function AssetLogo({
  ticker,
  src,
  color,
  manual = false,
  className,
}: {
  ticker: string;
  src: string | null;
  color: string | null;
  manual?: boolean;
  className?: string;
}) {
  const [state, setState] = useState<State>(src ? "loading" : "fallback");
  const check = useCallback((img: HTMLImageElement) => {
    setState(img.naturalWidth === AUVP_PLACEHOLDER_SIZE ? "fallback" : "image");
  }, []);
  // An image already in the cache may finish loading before hydration, when
  // onLoad is no longer fired.
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (img?.complete && img.naturalWidth > 0) check(img);
    },
    [check],
  );
  const c = color ?? FALLBACK_COLOR;

  return (
    <span
      aria-hidden
      data-testid="asset-logo"
      data-state={state}
      className={cn(
        "relative inline-flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border text-[10px] font-semibold",
        className,
      )}
      style={{ borderColor: c, backgroundColor: `color-mix(in oklab, ${c} 22%, transparent)` }}
    >
      {manual ? <Landmark className="size-3.5" /> : tickerInitials(ticker)}
      {src && state !== "fallback" && (
        // A plain <img>: the logos are small external SVGs that next/image
        // would only proxy through the server.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          src={src}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(e) => check(e.currentTarget)}
          onError={() => setState("fallback")}
          className={cn(
            "absolute inset-0 size-full bg-background object-contain transition-opacity",
            state === "image" ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </span>
  );
}
