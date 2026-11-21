import { z } from "zod";
import { parseDecimal } from "@/lib/format";

export const MODE_LABELS = { questionnaire: "Questionário", manual: "Manual" } as const;
export const QUESTIONNAIRE_LABELS = { stocks: "Ações", real_estate: "FIIs" } as const;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

/** Target typed in percent (pt-BR comma accepted). */
const targetPctSchema = z
  .string()
  .transform(parseDecimal)
  .pipe(
    z
      .number({ error: "Informe a meta" })
      .min(0, "Meta entre 0 e 100")
      .max(100, "Meta entre 0 e 100"),
  );

/** Minimum purchase (#38) typed in BRL; empty = none. */
const minPurchaseSchema = z
  .string()
  .transform((s) => (s.trim() === "" ? null : parseDecimal(s)))
  .pipe(
    z.number({ error: "Número inválido" }).min(0, "Compra mínima não pode ser negativa").nullable(),
  );

/** Stored minimum → editable text: 100 → "100", 12.5 → "12,5"; null → "". */
export const minPurchaseToText = (value: number | null) =>
  value === null ? "" : String(value).replace(".", ",");

/** 30 → 0.3, rounded to 4 decimals of percent. */
const pctToFraction = (pct: number) => Math.round(pct * 10_000) / 1_000_000;

/** Fraction → editable percent text: 0.065 → "6,5". */
export const fractionToPctText = (fraction: number) =>
  String(Math.round(fraction * 1_000_000) / 10_000).replace(".", ",");

/** Class form: target typed in percent, stored as a 0–1 fraction. */
export const classFormSchema = z
  .object({
    name: z.string().trim().min(1, "Informe o nome"),
    targetPct: targetPctSchema,
    mode: z.enum(["questionnaire", "manual"]),
    questionnaire: z.enum(["stocks", "real_estate"]).nullable(),
    /** "#RRGGBB" or empty (no color). */
    color: z
      .string()
      .trim()
      .refine((s) => s === "" || HEX_COLOR.test(s), "Cor no formato #RRGGBB")
      .transform((s) => (s === "" ? null : s.toUpperCase())),
    minPurchase: minPurchaseSchema,
  })
  .refine((v) => v.mode !== "questionnaire" || v.questionnaire !== null, {
    message: "Escolha o questionário",
    path: ["questionnaire"],
  })
  .transform(({ targetPct, ...v }) => ({
    ...v,
    target: pctToFraction(targetPct),
    questionnaire: v.mode === "questionnaire" ? v.questionnaire : null,
  }));

/** Bulk edit of every class target at once (the /classes list). */
export const targetsFormSchema = z
  .array(z.object({ id: z.number().int(), targetPct: targetPctSchema }))
  .transform((rows) => rows.map(({ id, targetPct }) => ({ id, target: pctToFraction(targetPct) })));

export type TargetsFormInput = z.input<typeof targetsFormSchema>;

export type ClassFormInput = z.input<typeof classFormSchema>;
export type ClassFormValues = z.output<typeof classFormSchema>;

/** Field names shown in the tag-limit form and list (#27). */
export const TAG_FIELD_LABELS = { sector: "Setor", exposure: "Exposição", tag: "Tag" } as const;

/** Tag limit (#27): a value of sector/exposure/tag and its cap, typed in percent, stored as a 0–1 fraction. */
export const tagLimitFormSchema = z
  .object({
    field: z.enum(["sector", "exposure", "tag"]),
    value: z.string().trim().min(1, "Escolha o valor"),
    maxPctText: z
      .string()
      .transform(parseDecimal)
      .pipe(
        z
          .number({ error: "Informe o limite" })
          .gt(0, "Limite entre 0 e 100")
          .max(100, "Limite entre 0 e 100"),
      ),
  })
  .transform(({ maxPctText, ...v }) => ({ ...v, maxPct: pctToFraction(maxPctText) }));

export type TagLimitFormInput = z.input<typeof tagLimitFormSchema>;
export type TagLimitFormValues = z.output<typeof tagLimitFormSchema>;

export type ActionResult = { ok: true } | { ok: false; error: string };
