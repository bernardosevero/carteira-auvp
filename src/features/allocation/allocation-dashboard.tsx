import { ChevronDown, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { AssetTags, AuvpLink, ClassDot } from "@/components/asset-chips";
import { AssetLogo } from "@/components/asset-logo";
import { Badge } from "@/components/ui/badge";
import type { EvaluatedAsset, EvaluatedClass, PortfolioEvaluation, TagLimit } from "@/domain/types";
import { logoUrl } from "@/features/assets/logos";
import {
  formatBRL,
  formatDate,
  formatDateTime,
  formatIndexerRate,
  formatPct,
  formatPp,
  formatQuantity,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { groupByMaturity, projectAtMaturity, todayInSaoPaulo } from "./fixed-income";
import { RefreshQuotesButton } from "./refresh-quotes-button";
import {
  allocationWarnings,
  deviationStatus,
  summarizeTagGroups,
  tagLimitStatus,
  type DeviationStatus,
  type TagField,
  type TagGroup,
  type TagGroupKey,
  type TagSummary,
} from "./summary";

const STATUS_LABELS: Record<DeviationStatus, string> = {
  below: "abaixo da meta",
  on_target: "na meta",
  above: "acima da meta",
};

const STATUS_CLASSES: Record<DeviationStatus, string> = {
  below: "text-amber-700 dark:text-amber-400",
  on_target: "text-muted-foreground",
  above: "text-sky-700 dark:text-sky-400",
};

const ORIGIN_SHORT = {
  answers: "respostas",
  imported: "não verificada",
  incomplete: "incompleta",
} as const;

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
      <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </li>
  );
}

function tickers(list: EvaluatedAsset[]) {
  return list.map((a) => a.asset.ticker).join(", ");
}

function Warnings({ evaluation }: { evaluation: PortfolioEvaluation }) {
  const w = allocationWarnings(evaluation);
  const items: React.ReactNode[] = [];
  if (w.targetSum !== null) {
    items.push(
      <>
        As metas das classes somam {formatPct(w.targetSum, 2)}.{" "}
        <Link href="/classes" className="underline underline-offset-4">
          Ajustar classes
        </Link>
      </>,
    );
  }
  if (w.incomplete.length > 0) {
    items.push(
      <>
        {w.incomplete.length === 1
          ? "1 ativo incompleto"
          : `${w.incomplete.length} ativos incompletos`}{" "}
        ({tickers(w.incomplete)}).{" "}
        <Link href="/questionario" className="underline underline-offset-4">
          Responder questionário
        </Link>
      </>,
    );
  }
  if (w.unverifiedCount > 0) {
    items.push(
      <>
        {w.unverifiedCount === 1
          ? "1 nota não verificada"
          : `${w.unverifiedCount} notas não verificadas`}{" "}
        (importadas).{" "}
        <Link href="/questionario" className="underline underline-offset-4">
          Revisar
        </Link>
      </>,
    );
  }
  if (w.withoutQuote.length > 0) {
    items.push(<>Sem cotação: {tickers(w.withoutQuote)}.</>);
  }
  if (w.withoutClass.length > 0) {
    items.push(
      <>
        Sem classe: {tickers(w.withoutClass)}.{" "}
        <Link href="/ativos" className="underline underline-offset-4">
          Editar ativos
        </Link>
      </>,
    );
  }
  if (items.length === 0) return null;
  return (
    <ul aria-label="Avisos" className="flex flex-col gap-2">
      {items.map((item, i) => (
        <Warning key={i}>{item}</Warning>
      ))}
    </ul>
  );
}

/** Indexer + rate, maturity and, for prefixed bonds, the value at maturity. */
function BondDetails({ a, today }: { a: EvaluatedAsset; today: string }) {
  const { indexer, rate, maturityDate } = a.asset;
  if (!indexer && !maturityDate) return null;
  const projection = projectAtMaturity(a, today);
  return (
    <div
      className="col-span-2 flex flex-col text-xs text-muted-foreground"
      data-testid="bond-details"
    >
      <span>
        {indexer && <span className="text-foreground">{formatIndexerRate(indexer, rate)}</span>}
        {indexer && maturityDate && " · "}
        {maturityDate && <>venc. {formatDate(maturityDate)}</>}
      </span>
      {projection && (
        <span className="tabular-nums" data-testid="maturity-projection">
          No vencimento: {formatBRL(projection.gross)} bruto
          {projection.net !== null && <> · {formatBRL(projection.net)} líquido</>}
        </span>
      )}
    </div>
  );
}

function AssetRow({ a, color, today }: { a: EvaluatedAsset; color: string | null; today: string }) {
  const status = deviationStatus(a.deviation);
  const hasTags = !!(a.asset.sector || a.asset.exposure || a.asset.tag);
  return (
    <li
      aria-label={a.asset.ticker}
      className="grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1 px-3 py-2 text-sm"
    >
      <AssetLogo
        ticker={a.asset.ticker}
        src={logoUrl(a.asset)}
        color={color}
        manual={a.asset.source === "Manual"}
        className="row-span-2 self-center"
      />
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <span className="font-medium">{a.asset.ticker}</span>
        <AuvpLink asset={a.asset} />
        {a.score !== null && (
          <span className="text-xs text-muted-foreground">
            nota {a.score}
            {a.scoreOrigin && a.scoreOrigin !== "answers" && ` · ${ORIGIN_SHORT[a.scoreOrigin]}`}
          </span>
        )}
        {a.scoreOrigin === "incomplete" && <Badge variant="destructive">incompleta</Badge>}
      </div>
      <span className="text-right tabular-nums">{formatBRL(a.valueBRL)}</span>
      <span className="text-xs text-muted-foreground">
        {a.asset.source !== "Manual" && (
          <>
            <span className="tabular-nums" data-testid="asset-quantity">
              {formatQuantity(a.asset.quantity)}
            </span>{" "}
            un. ·{" "}
          </>
        )}
        ideal {formatPct(a.idealPctOfPortfolio)} · atual {formatPct(a.currentPct)}
      </span>
      <span className={cn("text-right text-xs tabular-nums", STATUS_CLASSES[status])}>
        {formatPp(a.deviation)}
      </span>
      <BondDetails a={a} today={today} />
      {hasTags && (
        <div className="col-span-2 col-start-2 flex flex-wrap gap-1">
          <AssetTags asset={a.asset} />
        </div>
      )}
    </li>
  );
}

function ClassCard({
  c,
  assets,
  scale,
  today,
}: {
  c: EvaluatedClass;
  assets: EvaluatedAsset[];
  scale: number;
  today: string;
}) {
  const status = deviationStatus(c.deviation);
  // Bonds are grouped by maturity bucket; other classes keep a flat list.
  const maturityGroups = groupByMaturity(assets, c.valueBRL, today);
  const width = (v: number) => `${scale > 0 ? Math.min(100, (v / scale) * 100) : 0}%`;
  return (
    <li aria-label={c.assetClass.name} className="rounded-xl border">
      <details className="group">
        <summary className="flex cursor-pointer list-none flex-col gap-2 p-3 [&::-webkit-details-marker]:hidden">
          <div className="flex items-center gap-2">
            <ClassDot color={c.assetClass.color} />
            <span className="min-w-0 flex-1 truncate font-medium">{c.assetClass.name}</span>
            <span
              className={cn("text-sm font-medium tabular-nums", STATUS_CLASSES[status])}
              data-testid="class-deviation"
            >
              {formatPp(c.deviation)}
            </span>
            <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
          </div>
          <div className="relative h-2 rounded-full bg-muted" aria-hidden>
            <div
              className="h-2 rounded-full bg-primary"
              data-testid="class-bar"
              style={{
                width: width(c.currentPct),
                backgroundColor: c.assetClass.color ?? undefined,
              }}
            />
            <div
              className="absolute -top-1 h-4 w-0.5 bg-foreground"
              style={{ left: width(c.assetClass.target) }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              atual <strong className="text-foreground">{formatPct(c.currentPct)}</strong> · meta{" "}
              {formatPct(c.assetClass.target)}
            </span>
            <span className={STATUS_CLASSES[status]} data-testid="class-status">
              {STATUS_LABELS[status]}
            </span>
          </div>
        </summary>
        <div className="border-t">
          <p className="flex justify-between px-3 pt-2 text-xs text-muted-foreground">
            <span>{assets.length === 1 ? "1 ativo" : `${assets.length} ativos`}</span>
            <span>{formatBRL(c.valueBRL)}</span>
          </p>
          {maturityGroups.length > 0 ? (
            maturityGroups.map((g) => (
              <section key={g.bucket} aria-label={`Vencimento ${g.label}`} className="mt-2">
                <h3 className="flex items-center justify-between gap-2 bg-muted/60 px-3 py-1.5 text-xs font-medium">
                  <span>{g.label}</span>
                  <span className="tabular-nums" data-testid="maturity-subtotal">
                    {formatBRL(g.valueBRL)} · {formatPct(g.pct)}
                  </span>
                </h3>
                <ul className="divide-y">
                  {g.assets.map((a) => (
                    <AssetRow key={a.asset.id} a={a} color={c.assetClass.color} today={today} />
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <ul className="divide-y">
              {assets.map((a) => (
                <AssetRow key={a.asset.id} a={a} color={c.assetClass.color} today={today} />
              ))}
            </ul>
          )}
        </div>
      </details>
    </li>
  );
}

/** "Carteira" donut: current share per class, with a legend. */
function PortfolioDonut({ classes }: { classes: EvaluatedClass[] }) {
  const slices = classes.filter((c) => c.currentPct > 0);
  if (slices.length === 0) return null;
  const stops = slices.map((c, i) => {
    const start = slices.slice(0, i).reduce((sum, s) => sum + s.currentPct * 100, 0);
    return `${c.assetClass.color ?? "var(--muted-foreground)"} ${start}% ${start + c.currentPct * 100}%`;
  });
  return (
    <section aria-label="Carteira" className="flex items-center gap-4 rounded-xl border p-3">
      <div
        aria-hidden
        className="size-28 shrink-0 rounded-full [mask:radial-gradient(circle,transparent_55%,#000_56%)]"
        style={{ background: `conic-gradient(${stops.join(", ")})` }}
      />
      <ul className="flex min-w-0 flex-1 flex-col gap-1 text-xs">
        {slices.map((c) => (
          <li key={c.assetClass.id} className="flex items-center gap-2">
            <ClassDot color={c.assetClass.color} />
            <span className="min-w-0 flex-1 truncate">{c.assetClass.name}</span>
            <span className="text-muted-foreground tabular-nums">{formatPct(c.currentPct)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const TAG_GROUP_LABELS: Record<TagGroupKey, string> = {
  sector_stocks: "Setores — Ações",
  sector_real_estate: "Setores — FIIs",
  sector_other: "Setores — Outros",
  exposure: "Exposição",
  tag: "Tags",
};

/** "of the side" suffix for the share within a sector group. */
const GROUP_PCT_LABELS: Partial<Record<TagGroupKey, string>> = {
  sector_stocks: "das ações",
  sector_real_estate: "dos FIIs",
  sector_other: "dos outros",
};

const chevron = "size-4 shrink-0 text-muted-foreground transition-transform";

/** One value of a group (e.g. "Ouro"); opens to list its assets by value. */
function TagValue({
  t,
  field,
  limits,
  groupPctLabel,
}: {
  t: TagSummary;
  field: TagField;
  limits: TagLimit[];
  groupPctLabel?: string;
}) {
  return (
    <li aria-label={t.tag}>
      <details className="group/value">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-3 text-sm [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <span className="block truncate">{t.tag}</span>
            {groupPctLabel && (
              <span className="block text-xs text-muted-foreground tabular-nums">
                {formatPct(t.groupPct)} {groupPctLabel}
              </span>
            )}
          </span>
          <span className="tabular-nums" data-testid="tag-value">
            {formatBRL(t.valueBRL)}
          </span>
          <TagPct t={t} field={field} limits={limits} />
          <ChevronDown className={cn(chevron, "group-open/value:rotate-180")} />
        </summary>
        <ul className="mx-3 mb-3 divide-y rounded-lg bg-muted/50 text-sm">
          {t.assets.map((a) => (
            <li
              key={a.asset.id}
              aria-label={a.asset.ticker}
              className="flex items-center gap-2 px-3 py-2"
            >
              <ClassDot color={a.assetClass?.color ?? null} />
              <span className="min-w-0 flex-1 truncate font-medium">{a.asset.ticker}</span>
              {/* Inside a sector/exposure, the free tag tells the assets apart (e.g. EUA → S&P 500). */}
              {field !== "tag" && a.asset.tag && (
                <Badge variant="secondary" data-testid="asset-tag">
                  {a.asset.tag}
                </Badge>
              )}
              <span className="tabular-nums">{formatBRL(a.valueBRL)}</span>
              <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
                {formatPct(a.currentPct)}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  );
}

/** Sector / exposure / tag group, collapsed by default. */
function TagGroupCard({ g, limits }: { g: TagGroup; limits: TagLimit[] }) {
  const label = TAG_GROUP_LABELS[g.key];
  return (
    <section aria-label={label} className="rounded-xl border">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-2 p-3 [&::-webkit-details-marker]:hidden">
          <h2 className="min-w-0 flex-1 truncate font-semibold">{label}</h2>
          <span className="text-xs text-muted-foreground" data-testid="tag-group-count">
            {g.items.length === 1 ? "1 valor" : `${g.items.length} valores`}
          </span>
          <ChevronDown className={cn(chevron, "group-open:rotate-180")} />
        </summary>
        <ul className="flex flex-col divide-y border-t">
          {g.items.map((t) => (
            <TagValue
              key={t.tag}
              t={t}
              field={g.field}
              limits={limits}
              groupPctLabel={GROUP_PCT_LABELS[g.key]}
            />
          ))}
        </ul>
      </details>
    </section>
  );
}

/** "x%", or "x% / máx. y%" when the tag has a limit, highlighted when above it. */
function TagPct({ t, field, limits }: { t: TagSummary; field: TagField; limits: TagLimit[] }) {
  const limit = tagLimitStatus(limits, field, t);
  if (!limit)
    return (
      <span className="w-14 text-right text-muted-foreground tabular-nums">{formatPct(t.pct)}</span>
    );
  return (
    <span
      className={cn(
        "text-right tabular-nums",
        limit.over ? "font-medium text-destructive" : "text-muted-foreground",
      )}
      data-testid="tag-limit"
      data-over={limit.over || undefined}
    >
      {limit.over && (
        <>
          <TriangleAlert className="mr-1 inline size-3.5 align-[-2px]" aria-hidden />
          <span className="sr-only">Acima do limite: </span>
        </>
      )}
      {formatPct(t.pct)} / máx. {formatPct(limit.maxPct)}
    </span>
  );
}

const FIRST_STEPS: { href: string; label: string; detail: string }[] = [
  { href: "/classes", label: "Crie as classes", detail: "com a meta de cada uma, somando 100%." },
  {
    href: "/questionario/perguntas",
    label: "Cadastre as perguntas",
    detail: "dos questionários de Ações e FIIs.",
  },
  { href: "/ativos/novo", label: "Cadastre os ativos", detail: "com quantidade e preço médio." },
  { href: "/questionario", label: "Responda os questionários", detail: "de cada ativo." },
  { href: "/aporte", label: "Calcule o aporte", detail: "com o valor do mês." },
];

/** A fresh instance has no classes: say where to start instead of showing an empty list. */
function FirstSteps() {
  return (
    <section
      aria-labelledby="first-steps"
      className="flex flex-col gap-3 rounded-xl border p-4 text-sm"
    >
      <h2 id="first-steps" className="font-semibold">
        Primeiros passos
      </h2>
      <ol className="flex list-decimal flex-col gap-1.5 pl-5">
        {FIRST_STEPS.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="font-medium underline underline-offset-2">
              {s.label}
            </Link>{" "}
            <span className="text-muted-foreground">{s.detail}</span>
          </li>
        ))}
      </ol>
      <p className="text-muted-foreground">
        Para o app sugerir respostas pela AUVP, rode <code>npm run auvp:login</code> no seu
        computador.
      </p>
    </section>
  );
}

export function AllocationDashboard({
  evaluation,
  quotesUpdatedAt,
  tagLimits = [],
}: {
  evaluation: PortfolioEvaluation;
  quotesUpdatedAt: Date | null;
  tagLimits?: TagLimit[];
}) {
  const scale = Math.max(
    ...evaluation.classes.flatMap((c) => [c.currentPct, c.assetClass.target]),
    0,
  );
  const tagGroups = summarizeTagGroups(evaluation);
  const today = todayInSaoPaulo(new Date());
  const byClass = (id: number) =>
    evaluation.assets
      .filter((a) => a.assetClass?.id === id)
      .sort((x, y) => (y.valueBRL ?? 0) - (x.valueBRL ?? 0));

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-sm text-muted-foreground">Patrimônio</h1>
        <p className="text-3xl font-semibold tabular-nums" data-testid="total-value">
          {formatBRL(evaluation.totalValue)}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground" data-testid="quotes-updated-at">
            Cotações de {formatDateTime(quotesUpdatedAt)}
            {evaluation.usdBrl !== null && ` · US$ 1 = ${formatBRL(evaluation.usdBrl)}`}
          </p>
          <RefreshQuotesButton />
        </div>
      </div>

      <Warnings evaluation={evaluation} />

      <PortfolioDonut classes={evaluation.classes} />

      {evaluation.classes.length === 0 ? (
        <FirstSteps />
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Classes</h2>
          <ul className="flex flex-col gap-2">
            {evaluation.classes.map((c) => (
              <ClassCard
                key={c.assetClass.id}
                c={c}
                assets={byClass(c.assetClass.id)}
                scale={scale}
                today={today}
              />
            ))}
          </ul>
        </section>
      )}

      {tagGroups.length > 0 && (
        <div className="flex flex-col gap-2">
          {tagGroups.map((g) => (
            <TagGroupCard key={g.key} g={g} limits={tagLimits} />
          ))}
        </div>
      )}
    </section>
  );
}
