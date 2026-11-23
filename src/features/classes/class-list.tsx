"use client";

import { Pencil, Plus, TriangleAlert } from "lucide-react";
import { ClassDot } from "@/components/asset-chips";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatBRL, formatPct, parseDecimal } from "@/lib/format";
import { updateTargets } from "./actions";
import { ClassFormDialog } from "./class-form-dialog";
import { DeleteClassButton } from "./delete-class-button";
import type { ClassWithCount } from "./queries";
import { fractionToPctText, MODE_LABELS, QUESTIONNAIRE_LABELS } from "./schema";

const isValidPct = (pct: number) => Number.isFinite(pct) && pct >= 0 && pct <= 100;

/** Class list whose targets are edited inline; the total updates as you type and one button saves them all. */
export function ClassList({ classes }: { classes: ClassWithCount[] }) {
  // Only the rows the user touched; the others keep showing the saved value.
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [pending, startTransition] = useTransition();

  const textOf = (c: ClassWithCount) => edits[c.id] ?? fractionToPctText(c.target);
  const pcts = classes.map((c) => parseDecimal(textOf(c)));
  const allValid = pcts.every(isValidPct);
  const total = pcts.reduce((sum, pct) => sum + (isValidPct(pct) ? pct : 0), 0) / 100;
  const totalOk = Math.abs(total - 1) < 1e-6;
  const dirty = classes.some(
    (c) => c.id in edits && parseDecimal(edits[c.id]) !== parseDecimal(fractionToPctText(c.target)),
  );

  function save() {
    const rows = classes.map((c) => ({ id: c.id, targetPct: textOf(c) }));
    startTransition(async () => {
      const result = await updateTargets(rows);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Metas salvas");
      setEdits({});
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Classes</h1>
        <ClassFormDialog
          trigger={
            <Button>
              <Plus /> Nova classe
            </Button>
          }
        />
      </div>

      <p className="text-sm" data-testid="targets-total">
        Total das metas: <strong>{formatPct(total, 2)}</strong>
      </p>
      {!totalOk && (
        <p
          role="alert"
          className="flex items-center gap-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          <TriangleAlert className="size-4 shrink-0" />
          As metas somam {formatPct(total, 2)}; precisam somar 100% (
          {total < 1 ? "faltam" : "sobram"} {formatPct(Math.abs(1 - total), 2)}).
        </p>
      )}

      <ul className="flex flex-col divide-y rounded-xl border">
        {classes.map((c, i) => (
          <li key={c.id} aria-label={c.name} className="flex items-center gap-2 p-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-medium">
                <ClassDot color={c.color} />
                <span className="truncate">{c.name}</span>
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Badge variant="secondary">{MODE_LABELS[c.mode]}</Badge>
                {c.questionnaire && (
                  <Badge variant="outline">{QUESTIONNAIRE_LABELS[c.questionnaire]}</Badge>
                )}
                <span>
                  {c.assetCount} {c.assetCount === 1 ? "ativo" : "ativos"}
                </span>
                {c.minPurchase !== null && c.minPurchase > 0 && (
                  <span>compra mín. {formatBRL(c.minPurchase)}</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Input
                aria-label={`Meta de ${c.name} (%)`}
                inputMode="decimal"
                className="w-16 text-right font-semibold tabular-nums"
                value={textOf(c)}
                onChange={(e) => setEdits((prev) => ({ ...prev, [c.id]: e.target.value }))}
                onFocus={(e) => e.target.select()}
                aria-invalid={!isValidPct(pcts[i])}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
            <ClassFormDialog
              assetClass={c}
              trigger={
                <Button variant="ghost" size="icon-sm" aria-label={`Editar ${c.name}`}>
                  <Pencil />
                </Button>
              }
            />
            <DeleteClassButton id={c.id} name={c.name} />
          </li>
        ))}
      </ul>

      {dirty && (
        <div className="sticky bottom-20 z-30 flex items-center justify-end gap-2 rounded-xl border bg-background p-3 shadow-lg md:bottom-4">
          {!allValid && <p className="mr-auto text-sm text-destructive">Metas entre 0 e 100</p>}
          <Button variant="ghost" disabled={pending} onClick={() => setEdits({})}>
            Descartar
          </Button>
          <Button disabled={pending || !allValid} onClick={save}>
            Salvar metas
          </Button>
        </div>
      )}
    </section>
  );
}
