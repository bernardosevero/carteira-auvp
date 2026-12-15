import { z } from "zod";
import { parseDecimal } from "@/lib/format";

export const SOURCE_LABELS = {
  B3: "B3",
  US: "EUA",
  Crypto: "Cripto",
  Fund: "Fundo",
  Manual: "Manual",
} as const;

/** "11222333000181" or "11.222.333/0001-81" → the punctuated form CVM uses; null if it isn't a CNPJ. */
function formatCnpj(input: string): string | null {
  // CNPJs issued since July 2026 may have letters, except in the two check digits.
  const match = /^([0-9A-Z]{2})([0-9A-Z]{3})([0-9A-Z]{3})([0-9A-Z]{4})(\d{2})$/.exec(
    input.replace(/[.\-/\s]/g, "").toUpperCase(),
  );
  return match && `${match[1]}.${match[2]}.${match[3]}/${match[4]}-${match[5]}`;
}

const text = z.string().trim();
const optionalText = text.transform((s) => (s === "" ? null : s));
const number = (message = "Número inválido") =>
  z
    .string()
    .transform(parseDecimal)
    .pipe(z.number({ error: message }));
const optionalNumber = z
  .string()
  .transform((s) => (s.trim() === "" ? null : parseDecimal(s)))
  .pipe(z.number({ error: "Número inválido" }).nullable());
/** `<input type="date">` value ("YYYY-MM-DD"); empty = null. */
const optionalDate = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .pipe(
    z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida")
      .nullable(),
  );

export const INDEXER_LABELS = {
  pre: "Prefixado",
  ipca: "IPCA+",
  cdi: "% do CDI",
  selic: "Selic",
} as const;

/** Asset form: numbers typed as text (pt-BR comma accepted). */
export const assetFormSchema = z
  .object({
    ticker: text.min(1, "Informe o ticker").transform((s) => s.toUpperCase()),
    description: optionalText,
    type: text.min(1, "Informe o tipo"),
    classId: z.string().transform((s) => (s === "" ? null : Number(s))),
    source: z.enum(["B3", "US", "Crypto", "Fund", "Manual"]),
    quoteId: optionalText,
    currency: z.enum(["BRL", "USD"]),
    quantity: number("Informe a quantidade").pipe(
      z.number().min(0, "Quantidade não pode ser negativa"),
    ),
    averagePrice: optionalNumber.pipe(
      z.number().min(0, "Preço médio não pode ser negativo").nullable(),
    ),
    manualValue: optionalNumber.pipe(z.number().min(0, "Valor não pode ser negativo").nullable()),
    manualWeight: optionalNumber.pipe(z.number().min(0, "Peso não pode ser negativo").nullable()),
    acceptsContribution: z.boolean(),
    tag: optionalText,
    sector: optionalText,
    exposure: optionalText,
    importedScore: optionalNumber.pipe(z.number().int("Nota deve ser inteira").nullable()),
    // Fixed income.
    maturityDate: optionalDate,
    purchaseDate: optionalDate,
    indexer: z.enum(["", "pre", "ipca", "cdi", "selic"]).transform((s) => (s === "" ? null : s)),
    /** Typed in percent ("12,5"), stored as a fraction (0.125). */
    rate: optionalNumber
      .pipe(z.number().min(0, "Taxa não pode ser negativa").nullable())
      .transform((n) => (n === null ? null : n / 100)),
    taxExempt: z.boolean(),
    /** Minimum purchase in BRL; empty = the class's, 0 = none. */
    minPurchase: optionalNumber.pipe(
      z.number().min(0, "Compra mínima não pode ser negativa").nullable(),
    ),
  })
  .superRefine((v, ctx) => {
    if (v.source === "Manual") {
      if (v.manualValue === null)
        ctx.addIssue({
          code: "custom",
          path: ["manualValue"],
          message: "Ativo Manual exige o valor (R$)",
        });
    } else if (v.source === "Fund") {
      if (formatCnpj(v.quoteId ?? "") === null)
        ctx.addIssue({
          code: "custom",
          path: ["quoteId"],
          message: "Informe o CNPJ do fundo (14 caracteres)",
        });
    } else if (v.quoteId === null) {
      ctx.addIssue({ code: "custom", path: ["quoteId"], message: "Informe o id da cotação" });
    }
    if (v.source === "B3" && !Number.isInteger(v.quantity)) {
      ctx.addIssue({
        code: "custom",
        path: ["quantity"],
        message: "Na B3 a quantidade deve ser inteira",
      });
    }
    if (v.purchaseDate && v.maturityDate && v.purchaseDate > v.maturityDate) {
      ctx.addIssue({
        code: "custom",
        path: ["purchaseDate"],
        message: "A aplicação deve ser antes do vencimento",
      });
    }
  })
  .transform((v) => {
    if (v.source === "Manual") return { ...v, quoteId: null };
    return v.source === "Fund" ? { ...v, quoteId: formatCnpj(v.quoteId ?? "") } : v;
  });

export type AssetFormInput = z.input<typeof assetFormSchema>;
export type AssetFormValues = z.output<typeof assetFormSchema>;

export type ActionResult = { ok: true } | { ok: false; error: string };
