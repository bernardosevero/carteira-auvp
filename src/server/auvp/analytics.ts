import { z } from "zod";
import type { AuvpAssetData, AuvpDividendYear, AuvpYear } from "@/domain/auvp-answers";
import { AuvpError, type AuvpClient } from "./client";

// Analítica data for the questionnaire suggestions (#26). Shapes confirmed against real responses
// captured on 2026-11-03 (src/server/auvp/fixtures/). Read-only: three GETs per asset.

/** `/api/balance` indicators we read; unknown ones come back as "---". */
export const BALANCE_INDICATORS = {
  roe: "roe",
  netDebtToEbitda: "divida_liquida_ebitda",
  marketCap: "valor_mercado",
  revenueCagr5y: "cagr_receita_5_anos",
  earningsCagr5y: "cagr_lucro_liquido_5_anos",
  priceToBook: "p_vp",
} as const satisfies Record<Exclude<keyof AuvpYear, "year">, string>;

/** Years of `/api/balance` to fetch: the 5 full ones plus the current (last 12 months). */
const BALANCE_YEARS = 5;

// An unknown ticker answers 200 with `{ status: 404, body: {...} }`.
const codesSchema = z.union([
  z.object({ status: z.literal(404) }),
  z.object({ symbol: z.string(), isFund: z.boolean() }),
]);
const balanceSchema = z.record(
  z.string(),
  z.record(z.string(), z.record(z.string(), z.string().nullable())),
);
const dividendsSchema = z.object({
  // Yearly totals ("2021"…) plus "Últ. 12M".
  data: z.array(z.object({ date: z.string(), dividend: z.number() })),
  // Each declared payment.
  dividends: z.array(
    z.object({ last_date_prior: z.string().nullable(), payment_date: z.string().nullable() }),
  ),
});

export type RawAnalytics = { codes: unknown; balance: unknown; dividends: unknown };

/** Fetches what `suggestAnswers` needs; null when AUVP does not know the ticker. */
export async function fetchAnalytics(
  client: AuvpClient,
  ticker: string,
  now: Date,
): Promise<AuvpAssetData | null> {
  const codes = await client.get("analytics", "/api/codes", { code: ticker });
  if ("status" in parse(codesSchema, codes, "/api/codes")) return null;
  const year = now.getFullYear();
  const balance = await client.get("analytics", "/api/balance", {
    codes: ticker,
    indicators: Object.values(BALANCE_INDICATORS).join(","),
    from: String(year - BALANCE_YEARS),
    to: String(year),
  });
  const dividends = await client.get("analytics", "/api/dividends", {
    code: ticker,
    period: "5Y",
    aggregate: "ANUAL",
  });
  return normalizeAnalytics(ticker, { codes, balance, dividends });
}

/** Raw Analítica responses → domain input. Throws `AuvpError("unexpected")` when a shape changed. */
export function normalizeAnalytics(ticker: string, raw: RawAnalytics): AuvpAssetData | null {
  const codes = parse(codesSchema, raw.codes, "/api/codes");
  if ("status" in codes) return null;
  const balance = parse(balanceSchema, raw.balance, "/api/balance")[ticker] ?? {};
  const dividends = parse(dividendsSchema, raw.dividends, "/api/dividends");

  const years: AuvpYear[] = Object.entries(balance)
    .filter(([year]) => /^\d{4}$/.test(year))
    .map(([year, values]) => ({
      year: Number(year),
      ...(Object.fromEntries(
        Object.entries(BALANCE_INDICATORS).map(([field, indicator]) => [
          field,
          toNumber(values[indicator]),
        ]),
      ) as Omit<AuvpYear, "year">),
    }))
    .sort((a, b) => a.year - b.year);

  const monthsByYear = new Map<number, Set<string>>();
  for (const d of dividends.dividends) {
    const date = d.last_date_prior ?? d.payment_date;
    if (!date) continue;
    const year = Number(date.slice(0, 4));
    monthsByYear.set(year, (monthsByYear.get(year) ?? new Set()).add(date.slice(0, 7)));
  }
  const dividendYears: AuvpDividendYear[] = dividends.data
    .filter((d) => /^\d{4}$/.test(d.date))
    .map((d) => ({
      year: Number(d.date),
      total: d.dividend,
      paymentMonths: monthsByYear.get(Number(d.date))?.size ?? 0,
    }))
    .sort((a, b) => a.year - b.year);

  return { ticker: codes.symbol, isFund: codes.isFund, years, dividendYears };
}

function parse<T>(schema: z.ZodType<T>, data: unknown, path: string): T {
  const result = schema.safeParse(data);
  if (!result.success) throw new AuvpError("unexpected", `A AUVP mudou o formato de ${path}`);
  return result.data;
}

/** "31.41" → 31.41; "---", "" or null → null. */
function toNumber(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  return value.trim() === "" || Number.isNaN(n) ? null : n;
}
