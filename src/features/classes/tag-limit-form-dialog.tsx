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
import type { TagField, TagLimit } from "@/domain/types";
import { createTagLimit, updateTagLimit } from "./actions";
import {
  fractionToPctText,
  TAG_FIELD_LABELS,
  tagLimitFormSchema,
  type TagLimitFormInput,
  type TagLimitFormValues,
} from "./schema";

function defaults(limit?: TagLimit): TagLimitFormInput {
  if (!limit) return { field: "exposure", value: "", maxPctText: "" };
  return { field: limit.field, value: limit.value, maxPctText: fractionToPctText(limit.maxPct) };
}

/** Create (no `limit`) or edit a tag limit; the value is picked from the tags the assets already use. */
export function TagLimitFormDialog({
  limit,
  values,
  trigger,
}: {
  limit?: TagLimit;
  values: Record<TagField, string[]>;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const form = useForm<TagLimitFormInput, unknown, TagLimitFormValues>({
    resolver: zodResolver(tagLimitFormSchema),
    defaultValues: defaults(limit),
  });
  const field = useWatch({ control: form.control, name: "field" });
  // Keep the stored value selectable even if no asset uses it anymore.
  const options =
    limit && limit.field === field && !values[field].includes(limit.value)
      ? [limit.value, ...values[field]]
      : values[field];

  const onSubmit = form.handleSubmit(() => {
    const raw = form.getValues();
    startTransition(async () => {
      const result = limit ? await updateTagLimit(limit.id, raw) : await createTagLimit(raw);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(limit ? "Limite atualizado" : "Limite criado");
      setOpen(false);
      if (!limit) form.reset(defaults());
    });
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset(defaults(limit));
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{limit ? `Editar limite de ${limit.value}` : "Novo limite"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            <Controller
              name="field"
              control={form.control}
              render={({ field: f }) => (
                <Field>
                  <FieldLabel htmlFor="limit-field">Campo</FieldLabel>
                  <Select
                    value={f.value}
                    onValueChange={(next) => {
                      f.onChange(next);
                      form.setValue("value", "");
                    }}
                  >
                    <SelectTrigger id="limit-field" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(TAG_FIELD_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            />
            <Controller
              name="value"
              control={form.control}
              render={({ field: f, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="limit-value">Valor</FieldLabel>
                  <Select
                    value={f.value}
                    onValueChange={f.onChange}
                    disabled={options.length === 0}
                  >
                    <SelectTrigger
                      id="limit-value"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue
                        placeholder={
                          options.length === 0 ? "Nenhum ativo usa esse campo" : "Escolha"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((value) => (
                        <SelectItem key={value} value={value}>
                          {value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              name="maxPctText"
              control={form.control}
              render={({ field: f, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="limit-max">Limite (% do patrimônio)</FieldLabel>
                  <Input
                    id="limit-max"
                    inputMode="decimal"
                    {...f}
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    Ao atingir o limite, o aporte deixa de comprar ativos com esse valor.
                  </FieldDescription>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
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
