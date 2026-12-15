import { z } from "zod";
import type { Source } from "@/domain/types";
import { parseDecimal } from "@/lib/format";

/** Raw text from the form (pt-BR) or an already parsed number. */
const positive = (label: string) =>
  z
    .union([z.string(), z.number()])
    .transform((value) => (typeof value === "string" ? parseDecimal(value) : value))
    .pipe(z.number({ error: `${label} inválido` }).gt(0, `${label} deve ser maior que zero`));

/** One purchase, registered on its own from its row on /aporte. */
export const registerLineSchema = z.object({
  assetId: z.number().int(),
  quantity: positive("Quantidade"),
  price: positive("Preço"),
});

export type RegisterLineInput = z.input<typeof registerLineSchema>;

/** True when `value` has at most `decimals` decimal places (tolerating float noise). */
function hasAtMostDecimals(value: number, decimals: number): boolean {
  const scaled = value * 10 ** decimals;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/**
 * Source-specific rule: whole shares on B3, up to 6 decimals on US,
 * Crypto and Fund (the same precision the suggestion uses), cents for Manual (the
 * "quantity" is the value in R$). Returns the error message, if any.
 */
export function quantityError(source: Source, quantity: number): string | null {
  switch (source) {
    case "B3":
      return Number.isInteger(quantity) ? null : "Na B3 a quantidade deve ser inteira";
    case "US":
    case "Crypto":
    case "Fund":
      return hasAtMostDecimals(quantity, 6) ? null : "Use no máximo 6 casas decimais";
    case "Manual":
      return hasAtMostDecimals(quantity, 2) ? null : "Informe o valor em centavos (2 casas)";
  }
}
