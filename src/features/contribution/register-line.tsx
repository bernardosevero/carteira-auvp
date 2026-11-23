"use client";

import { CircleCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { Currency } from "@/domain/types";
import { formatQuantity, parseDecimal } from "@/lib/format";
import { registerPurchase } from "./register-actions";
import type { RegisterAssetOption } from "./register-calc";
import { quantityError } from "./register-schema";

const toText = (n: number | null) =>
  n === null ? "" : n.toLocaleString("pt-BR", { maximumFractionDigits: 8, useGrouping: false });

/** Price in the asset's own currency (USD for US assets). */
const formatMoney = (value: number, currency: Currency) =>
  value.toLocaleString("pt-BR", { style: "currency", currency, maximumFractionDigits: 6 });

function lineErrors(
  source: RegisterAssetOption["source"],
  quantityText: string,
  priceText: string,
): { quantity?: string; price?: string } {
  const quantity = parseDecimal(quantityText);
  const price = parseDecimal(priceText);
  return {
    quantity: !(quantity > 0)
      ? "Quantidade deve ser maior que zero"
      : (quantityError(source, quantity) ?? undefined),
    price: !(price > 0) ? "Preço deve ser maior que zero" : undefined,
  };
}

interface Registered {
  quantity: number;
  price: number;
}

/**
 * "Registrar" for one purchase (#24): opens quantity/price (value for Manual)
 * prefilled with the suggestion and saves only this asset. Once saved the line
 * shows what was recorded and cannot be registered again on this screen.
 */
export function RegisterLine({
  option,
  suggestedQuantity,
  initiallyOpen = false,
  onRegistered,
  onCancel,
}: {
  option: RegisterAssetOption;
  suggestedQuantity: number | null;
  initiallyOpen?: boolean;
  onRegistered: () => void;
  /** Called by "Cancelar" instead of just closing (lines added outside the suggestion). */
  onCancel?: () => void;
}) {
  const manual = option.source === "Manual";
  const [open, setOpen] = useState(initiallyOpen);
  const [quantity, setQuantity] = useState(toText(suggestedQuantity));
  // Manual: the "quantity" is the value in R$ and the price is always 1.
  const [price, setPrice] = useState(manual ? "1" : toText(option.unitPrice));
  const [showErrors, setShowErrors] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [registered, setRegistered] = useState<Registered | null>(null);
  const [pending, startTransition] = useTransition();

  if (registered) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
        <CircleCheck className="size-4 shrink-0" />
        <span>
          Registrado:{" "}
          {manual
            ? formatMoney(registered.quantity, "BRL")
            : `${formatQuantity(registered.quantity)} × ${formatMoney(registered.price, option.currency)}`}
        </span>
      </p>
    );
  }

  if (!open) {
    return (
      <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          Registrar
        </Button>
      </div>
    );
  }

  const errors = showErrors ? lineErrors(option.source, quantity, price) : {};
  const id = `register-${option.id}`;

  const submit = () => {
    setShowErrors(true);
    setServerError(null);
    if (Object.values(lineErrors(option.source, quantity, price)).some(Boolean)) return;
    startTransition(async () => {
      const result = await registerPurchase({ assetId: option.id, quantity, price });
      if (!result.ok) return void setServerError(result.error);
      setRegistered({ quantity: result.quantity, price: result.price });
      onRegistered();
      toast.success(`${option.ticker} registrado`);
    });
  };

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-2">
      <div className="grid grid-cols-2 gap-2">
        <Field data-invalid={!!errors.quantity}>
          <FieldLabel htmlFor={`${id}-quantity`}>{manual ? "Valor (R$)" : "Quantidade"}</FieldLabel>
          <Input
            id={`${id}-quantity`}
            inputMode="decimal"
            value={quantity}
            aria-invalid={!!errors.quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <FieldError>{errors.quantity}</FieldError>
        </Field>
        {!manual && (
          <Field data-invalid={!!errors.price}>
            <FieldLabel htmlFor={`${id}-price`}>Preço pago ({option.currency})</FieldLabel>
            <Input
              id={`${id}-price`}
              inputMode="decimal"
              value={price}
              aria-invalid={!!errors.price}
              onChange={(e) => setPrice(e.target.value)}
            />
            <FieldError>{errors.price}</FieldError>
          </Field>
        )}
      </div>
      {serverError && (
        <p role="alert" className="text-sm text-destructive">
          {serverError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => (onCancel ? onCancel() : setOpen(false))}
        >
          Cancelar
        </Button>
        <Button size="sm" disabled={pending} onClick={submit}>
          Confirmar
        </Button>
      </div>
    </div>
  );
}
