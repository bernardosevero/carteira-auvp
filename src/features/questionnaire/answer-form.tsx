"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { evaluateScore } from "@/domain/score";
import type { AnswerValue } from "@/domain/types";
import { cn } from "@/lib/utils";
import { previewAuvpSuggestions, saveAnswers, saveImportedScore } from "./actions";
import { AuvpSuggestDialog } from "./auvp-suggest-dialog";
import { ORIGIN_LABELS } from "./labels";
import type { AssetQuestionnaire } from "./queries";

const OPTIONS: { value: AnswerValue; label: string }[] = [
  { value: "yes", label: "Sim" },
  { value: "no", label: "Não" },
];

export function AnswerForm({ data }: { data: AssetQuestionnaire }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>(data.answers);
  const [importedScore, setImportedScore] = useState(data.asset.importedScore?.toString() ?? "");

  const answered = Object.values(answers);
  const evaluation = evaluateScore(answered, data.questions.length, data.asset.importedScore);
  const yes = answered.filter((a) => a === "yes").length;

  const submit = () =>
    startTransition(async () => {
      const result = await saveAnswers(data.asset.id, answers);
      if (!result.ok) return void toast.error(result.error);
      toast.success("Respostas salvas");
      router.refresh();
    });

  const submitImported = () =>
    startTransition(async () => {
      const result = await saveImportedScore(data.asset.id, importedScore);
      if (!result.ok) return void toast.error(result.error);
      toast.success("Nota importada salva");
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3 rounded-xl border p-3" data-testid="score-summary">
        <div className="flex-1">
          <p className="text-sm text-muted-foreground">Nota</p>
          <p className="text-2xl font-semibold tabular-nums" data-testid="score">
            {evaluation.score ?? "—"}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1 text-xs text-muted-foreground">
          <Badge variant="secondary" data-testid="score-origin">
            {ORIGIN_LABELS[evaluation.origin]}
          </Badge>
          <span>
            {yes} sim · {answered.length - yes} não · {evaluation.missing} sem resposta
          </span>
        </div>
      </div>

      <div className="flex justify-end">
        <AuvpSuggestDialog
          label="Sugerir pela AUVP"
          load={() => previewAuvpSuggestions(data.asset.id)}
          onApplied={(saved) => setAnswers((prev) => ({ ...prev, ...saved[data.asset.id] }))}
        />
      </div>

      <ol className="flex flex-col divide-y rounded-xl border">
        {data.questions.map((q, i) => (
          <li key={q.id} className="flex flex-col gap-2 p-3">
            <p className="text-sm">
              <span className="font-medium">
                {i + 1}. {q.criterion}
              </span>
              <br />
              <span className="text-muted-foreground">{q.text}</span>
            </p>
            <div role="radiogroup" aria-label={q.criterion} className="grid grid-cols-2 gap-2">
              {OPTIONS.map((o) => {
                const checked = answers[q.id] === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: o.value }))}
                    className={cn(
                      "h-9 rounded-lg border text-sm font-medium transition-colors",
                      checked
                        ? o.value === "yes"
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-destructive bg-destructive/10 text-destructive"
                        : "hover:bg-muted",
                    )}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ol>

      <div className="flex justify-end">
        <Button onClick={submit} disabled={pending}>
          Salvar respostas
        </Button>
      </div>

      <Field>
        <FieldLabel htmlFor="imported-score">Nota importada (AUVP)</FieldLabel>
        <div className="flex gap-2">
          <Input
            id="imported-score"
            inputMode="numeric"
            value={importedScore}
            onChange={(e) => setImportedScore(e.target.value)}
          />
          <Button variant="outline" onClick={submitImported} disabled={pending}>
            Salvar nota
          </Button>
        </div>
        <FieldDescription>
          Vale enquanto o questionário estiver incompleto. Deixe vazio para remover.
        </FieldDescription>
      </Field>
    </div>
  );
}
