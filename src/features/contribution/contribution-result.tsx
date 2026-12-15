import { CircleAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { ClassBadge } from "@/components/asset-chips";
import { AssetLogo } from "@/components/asset-logo";
import { formatBRL, formatCota, formatPct, formatQuantity } from "@/lib/format";
import { fixLink } from "./fix-links";
import type { SuggestedPurchase } from "@/domain/types";
import type { ContributionSuggestion } from "./queries";

export function ContributionResultView({
  suggestion,
  purchaseAction,
  children,
}: {
  suggestion: ContributionSuggestion;
  /** Rendered at the bottom of each purchase row (the per-line "Registrar"). */
  purchaseAction?: (purchase: SuggestedPurchase) => React.ReactNode;
  children?: React.ReactNode;
}) {
  const { result, classes } = suggestion;

  if (result.errors.length > 0) {
    return (
      <section aria-label="Cálculo bloqueado" className="flex flex-col gap-2">
        <h2 className="font-semibold text-destructive">Cálculo bloqueado</h2>
        <ul className="flex flex-col gap-2">
          {result.errors.map((e, i) => {
            const link = fixLink(e);
            return (
              <li
                key={i}
                className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
              >
                <CircleAlert className="size-4 shrink-0" />
                <span className="flex-1">{e.message}</span>
                {link && (
                  <Link
                    href={link.href}
                    className="shrink-0 font-medium underline underline-offset-4"
                  >
                    {link.label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </section>
    );
  }

  return (
    <section aria-label="Sugestão de aporte" className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border p-3">
          <dt className="text-xs text-muted-foreground">Investido</dt>
          <dd className="text-lg font-semibold tabular-nums" data-testid="invested">
            {formatBRL(result.invested)}
          </dd>
        </div>
        <div className="rounded-xl border p-3">
          <dt className="text-xs text-muted-foreground">Sobra</dt>
          <dd className="text-lg font-semibold tabular-nums" data-testid="leftover">
            {formatBRL(result.leftover)}
          </dd>
        </div>
      </dl>

      {result.warnings.length > 0 && (
        <ul aria-label="Avisos" className="flex flex-col gap-2">
          {result.warnings.map((w, i) => (
            <li
              key={i}
              className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200"
            >
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span>{w.message}</span>
            </li>
          ))}
        </ul>
      )}

      {result.purchases.length > 0 && (
        <ul aria-label="Compras" className="flex flex-col divide-y rounded-xl border">
          {result.purchases.map((p) => (
            <li
              key={p.assetId}
              aria-label={p.ticker}
              data-source={p.source}
              data-quantity={p.quantity}
              data-value={p.value}
              className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-0.5 p-3 text-sm"
            >
              <AssetLogo
                ticker={p.ticker}
                src={suggestion.logos[p.assetId] ?? null}
                color={classes[p.classId]?.color ?? null}
                manual={p.source === "Manual"}
                className="row-span-2 self-center"
              />
              <span className="font-medium">{p.ticker}</span>
              <span className="text-right font-semibold tabular-nums">{formatBRL(p.value)}</span>
              <span className="flex">
                <ClassBadge
                  name={classes[p.classId]?.name ?? "—"}
                  color={classes[p.classId]?.color ?? null}
                />
              </span>
              <span className="text-right text-xs tabular-nums" data-testid="purchase-quantity">
                {formatQuantity(p.quantity)} ×{" "}
                {p.source === "Fund" ? formatCota(p.priceBRL) : formatBRL(p.priceBRL)}
              </span>
              <span className="col-span-2 col-start-2 text-xs text-muted-foreground tabular-nums">
                {formatPct(p.pctBefore, 2)} → {formatPct(p.pctAfter, 2)} · ideal{" "}
                {formatPct(p.idealPct, 2)}
              </span>
              {purchaseAction && <div className="col-span-2 mt-1.5">{purchaseAction(p)}</div>}
            </li>
          ))}
        </ul>
      )}

      {children}
    </section>
  );
}
