"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { AUVP_RULES } from "@/domain/auvp-answers";
import type { Question, Questionnaire } from "@/domain/types";
import { createQuestion, deleteQuestion, moveQuestion, updateQuestion } from "./actions";
import { QUESTIONNAIRE_TABS } from "./labels";
import type { ActionResult } from "./schema";

/** Criteria "Sugerir pela AUVP" can answer, so people typing their own questions use the same names. */
const auvpCriteria = (questionnaire: Questionnaire) => [
  ...new Set(AUVP_RULES.filter((r) => r.questionnaire === questionnaire).map((r) => r.criterion)),
];

function QuestionDialog({
  question,
  questionnaire,
  trigger,
}: {
  question?: Question;
  questionnaire: Questionnaire;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [criterion, setCriterion] = useState(question?.criterion ?? "");
  const [text, setText] = useState(question?.text ?? "");
  const [pending, startTransition] = useTransition();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      const input = { criterion, text };
      const result = question
        ? await updateQuestion(question.id, input)
        : await createQuestion(questionnaire, input);
      if (!result.ok) return void toast.error(result.error);
      toast.success(question ? "Pergunta atualizada" : "Pergunta adicionada");
      setOpen(false);
    });
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setCriterion(question?.criterion ?? "");
          setText(question?.text ?? "");
        }
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{question ? "Editar pergunta" : "Nova pergunta"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="question-criterion">Critério</FieldLabel>
              <Input
                id="question-criterion"
                value={criterion}
                onChange={(e) => setCriterion(e.target.value)}
                required
                aria-describedby="question-criterion-hint"
              />
              <FieldDescription id="question-criterion-hint">
                A AUVP sugere a resposta para os critérios {auvpCriteria(questionnaire).join(", ")}.
                Os outros você responde à mão.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="question-text">Pergunta</FieldLabel>
              <textarea
                id="question-text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                rows={4}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              />
            </Field>
          </FieldGroup>
          <DialogFooter className="mt-4">
            <Button type="submit" disabled={pending}>
              Salvar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteQuestionButton({ question }: { question: Question }) {
  const [pending, startTransition] = useTransition();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Excluir ${question.criterion}`}>
          <Trash2 />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Excluir “{question.criterion}”?</DialogTitle>
          <DialogDescription>
            As respostas a esta pergunta serão apagadas e as notas dos ativos deste questionário vão
            mudar.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="outline">Cancelar</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                await deleteQuestion(question.id);
                toast.success("Pergunta excluída");
              })
            }
          >
            Excluir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function QuestionManager({
  questionnaire,
  questions,
}: {
  questionnaire: Questionnaire;
  questions: Question[];
}) {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<ActionResult>) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error);
    });

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Perguntas</h1>
        <QuestionDialog
          questionnaire={questionnaire}
          trigger={
            <Button>
              <Plus /> Nova pergunta
            </Button>
          }
        />
      </div>
      <nav className="flex gap-2" aria-label="Questionários">
        {QUESTIONNAIRE_TABS.map((t) => (
          <Button
            key={t.value}
            asChild
            size="sm"
            variant={t.value === questionnaire ? "default" : "outline"}
          >
            <Link
              href={`/questionario/perguntas?q=${t.value}`}
              aria-current={t.value === questionnaire ? "page" : undefined}
            >
              {t.label}
            </Link>
          </Button>
        ))}
      </nav>

      {questions.length === 0 && (
        <p className="rounded-xl border p-4 text-sm text-muted-foreground">
          Nenhuma pergunta ainda. Use “Nova pergunta” para cadastrar as perguntas deste
          questionário, na ordem em que você as responde.
        </p>
      )}
      <ol className="flex flex-col divide-y rounded-xl border empty:hidden">
        {questions.map((q, i) => (
          <li key={q.id} aria-label={q.criterion} className="flex items-start gap-2 p-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium">
                {i + 1}. {q.criterion}
              </p>
              <p className="text-muted-foreground">{q.text}</p>
            </div>
            <div className="flex shrink-0 flex-col items-center sm:flex-row">
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Subir ${q.criterion}`}
                disabled={pending || i === 0}
                onClick={() => run(() => moveQuestion(q.id, "up"))}
              >
                <ArrowUp />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Descer ${q.criterion}`}
                disabled={pending || i === questions.length - 1}
                onClick={() => run(() => moveQuestion(q.id, "down"))}
              >
                <ArrowDown />
              </Button>
              <QuestionDialog
                question={q}
                questionnaire={questionnaire}
                trigger={
                  <Button variant="ghost" size="icon-sm" aria-label={`Editar ${q.criterion}`}>
                    <Pencil />
                  </Button>
                }
              />
              <DeleteQuestionButton question={q} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
