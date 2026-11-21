"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AssetClass } from "@/domain/types";
import { createClass, updateClass } from "./actions";
import {
  classFormSchema,
  fractionToPctText,
  minPurchaseToText,
  MODE_LABELS,
  QUESTIONNAIRE_LABELS,
  type ClassFormInput,
  type ClassFormValues,
} from "./schema";

function defaults(assetClass?: AssetClass): ClassFormInput {
  if (!assetClass)
    return {
      name: "",
      targetPct: "0",
      mode: "manual",
      questionnaire: null,
      color: "",
      minPurchase: "",
    };
  return {
    name: assetClass.name,
    targetPct: fractionToPctText(assetClass.target),
    mode: assetClass.mode,
    questionnaire: assetClass.questionnaire,
    color: assetClass.color ?? "",
    minPurchase: minPurchaseToText(assetClass.minPurchase),
  };
}

/** Create (no `assetClass`) or edit a class. */
export function ClassFormDialog({
  assetClass,
  trigger,
}: {
  assetClass?: AssetClass;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<ClassFormInput, unknown, ClassFormValues>({
    resolver: zodResolver(classFormSchema),
    defaultValues: defaults(assetClass),
  });
  const mode = useWatch({ control: form.control, name: "mode" });

  // The action re-validates the raw input with the same schema.
  const onSubmit = form.handleSubmit(() => {
    const raw = form.getValues();
    startTransition(async () => {
      const result = assetClass ? await updateClass(assetClass.id, raw) : await createClass(raw);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(assetClass ? "Classe atualizada" : "Classe criada");
      setOpen(false);
      if (!assetClass) form.reset(defaults());
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults(assetClass));
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{assetClass ? `Editar ${assetClass.name}` : "Nova classe"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Controller
              name="name"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="class-name">Nome</FieldLabel>
                  <Input id="class-name" {...field} aria-invalid={fieldState.invalid} />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="targetPct"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="class-target">Meta (%)</FieldLabel>
                  <Input
                    id="class-target"
                    inputMode="decimal"
                    {...field}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="minPurchase"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="class-min-purchase">Compra mínima (R$)</FieldLabel>
                  <Input
                    id="class-min-purchase"
                    inputMode="decimal"
                    placeholder="Sem mínimo"
                    {...field}
                    aria-invalid={fieldState.invalid}
                    aria-describedby="class-min-purchase-hint"
                  />
                  <FieldDescription id="class-min-purchase-hint">
                    O aporte não sugere compras menores que isso nos ativos da classe.
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="color"
              control={form.control}
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="class-color">Cor</FieldLabel>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Escolher cor"
                      className="h-9 w-12 shrink-0 cursor-pointer rounded-md border bg-transparent p-1"
                      value={/^#[0-9a-f]{6}$/i.test(field.value) ? field.value : "#888888"}
                      onChange={(e) => field.onChange(e.target.value.toUpperCase())}
                    />
                    <Input
                      id="class-color"
                      placeholder="#RRGGBB (vazio = sem cor)"
                      {...field}
                      aria-invalid={fieldState.invalid}
                    />
                  </div>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="mode"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="class-mode">Modo</FieldLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="class-mode" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(MODE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            {mode === "questionnaire" && (
              <Controller
                name="questionnaire"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="class-questionnaire">Questionário</FieldLabel>
                    <Select value={field.value ?? ""} onValueChange={field.onChange}>
                      <SelectTrigger
                        id="class-questionnaire"
                        className="w-full"
                        aria-invalid={fieldState.invalid}
                      >
                        <SelectValue placeholder="Escolha" />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(QUESTIONNAIRE_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            )}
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
