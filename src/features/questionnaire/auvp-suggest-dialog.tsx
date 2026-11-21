"use client";

import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnswerValue } from "@/domain/types";
import { cn } from "@/lib/utils";
import { applyAuvpAnswers } from "./actions";
import type { AssetSuggestions, SuggestionRow, SuggestionsResult } from "./schema";

const LABEL: Record<AnswerValue, string> = { yes: "Sim", no: "Não" };
const key = (assetId: number, questionId: number) => `${assetId}:${questionId}`;

/**
 * "Sugerir pela AUVP" (#26): asks the server for a preview and saves only the ticked rows.
 * A question without an answer starts ticked; one already answered differently starts unticked,
 * so a manual answer never changes unless the user ticks that row.
 */
export function AuvpSuggestDialog({
  label,
  load,
  onApplied,
  size = "default",
}: {
  label: string;
  load: () => Promise<SuggestionsResult>;
  /** Saved answers by asset id, for a form that keeps local state. */
  onApplied?: (saved: Record<number, Record<number, AnswerValue>>) => void;
  size?: "default" | "sm";
}) {
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [preview, setPreview] = useState<AssetSuggestions[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const open = () =>
    startLoading(async () => {
      const result = await load();
      if (!result.ok) return void toast.error(result.error, { duration: 10_000 });
      if (result.assets.length === 0)
        return void toast.info("Nenhum ativo com respostas faltando.");
      if (result.assets.every((a) => a.rows.length === 0)) {
        return void toast.info(result.assets.map((a) => `${a.ticker}: ${a.note}`).join(" "));
      }
      setPicked(
        new Set(
          result.assets.flatMap((a) =>
            a.rows.filter((r) => r.current === null).map((r) => key(a.assetId, r.questionId)),
          ),
        ),
      );
      // Assets with something to save first; the ones without data only carry a note.
      setPreview(
        [...result.assets].sort((a, b) => Number(b.rows.length > 0) - Number(a.rows.length > 0)),
      );
    });

  const toggle = (k: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(k)) next.add(k);
      return next;
    });

  const confirm = () =>
    startSaving(async () => {
      const saved: Record<number, Record<number, AnswerValue>> = {};
      for (const a of preview ?? []) {
        for (const r of a.rows) {
          if (picked.has(key(a.assetId, r.questionId)))
            (saved[a.assetId] ??= {})[r.questionId] = r.answer;
        }
      }
      const result = await applyAuvpAnswers(saved);
      if (!result.ok) return void toast.error(result.error);
      toast.success(picked.size === 1 ? "1 resposta gravada" : `${picked.size} respostas gravadas`);
      onApplied?.(saved);
      setPreview(null);
      router.refresh();
    });

  const multiple = (preview?.length ?? 0) > 1;

  return (
    <>
      <Button variant="outline" size={size} onClick={open} disabled={loading}>
        <Sparkles /> {loading ? "Consultando a AUVP…" : label}
      </Button>
      <Dialog open={preview !== null} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="flex max-h-[85vh] flex-col">
          <DialogHeader>
            <DialogTitle>Sugestões da AUVP</DialogTitle>
            <DialogDescription>
              Só as linhas marcadas são gravadas. Respostas que você já deu ficam desmarcadas.
            </DialogDescription>
          </DialogHeader>
          <div className="-mx-6 flex-1 overflow-y-auto px-6">
            {preview?.map((a) => (
              <section key={a.assetId} aria-label={a.ticker} className="flex flex-col gap-2 py-2">
                {multiple && <h3 className="text-sm font-semibold">{a.ticker}</h3>}
                {a.note && <p className="text-sm text-muted-foreground">{a.note}</p>}
                {a.rows.length > 0 && (
                  <ul className="flex flex-col divide-y rounded-xl border">
                    {a.rows.map((r) => (
                      <SuggestionItem
                        key={r.questionId}
                        row={r}
                        name={multiple ? `${a.ticker} ${r.criterion}` : r.criterion}
                        checked={picked.has(key(a.assetId, r.questionId))}
                        onToggle={() => toggle(key(a.assetId, r.questionId))}
                      />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Cancelar</Button>
            </DialogClose>
            <Button onClick={confirm} disabled={saving || picked.size === 0}>
              {picked.size === 1 ? "Gravar 1 resposta" : `Gravar ${picked.size} respostas`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SuggestionItem({
  row,
  name,
  checked,
  onToggle,
}: {
  row: SuggestionRow;
  name: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const same = row.current === row.answer;
  return (
    <li aria-label={name} className="flex gap-3 p-3">
      <input
        type="checkbox"
        aria-label={`Gravar ${name}`}
        className="mt-0.5 size-4 shrink-0 accent-primary disabled:opacity-40"
        checked={checked}
        disabled={same}
        onChange={onToggle}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">{row.criterion}</span>
          <Badge
            variant="outline"
            data-testid="suggested-answer"
            className={cn(
              row.answer === "yes"
                ? "border-primary text-primary"
                : "border-destructive text-destructive",
            )}
          >
            {LABEL[row.answer]}
          </Badge>
          {row.current !== null && (
            <span className="text-xs text-muted-foreground">
              {same ? "igual à resposta atual" : `atual: ${LABEL[row.current]}`}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground" data-testid="evidence">
          {row.evidence}
        </p>
      </div>
    </li>
  );
}
