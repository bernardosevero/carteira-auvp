import { inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { assets, quotes } from "@/db/schema";
import { USDBRL_QUOTE_ID, type Asset, type Quote } from "@/domain/types";
import { getQuotesWith, type GetQuotesOptions, type QuoteStore } from "./cache";
import { defaultFetcher, type QuoteRequest } from "./providers";

const dbStore: QuoteStore = {
  read: (ids) =>
    ids.length ? db.select().from(quotes).where(inArray(quotes.id, ids)) : Promise.resolve([]),
  async write(rows) {
    await db.transaction(async (tx) => {
      for (const row of rows) {
        await tx.insert(quotes).values(row).onConflictDoUpdate({ target: quotes.id, set: row });
      }
    });
  },
};

/** What to fetch for each asset with a quote (Manual-source assets have none). */
export function quoteRequestsFor(list: Pick<Asset, "source" | "quoteId">[]): QuoteRequest[] {
  const requests: QuoteRequest[] = [{ id: USDBRL_QUOTE_ID, kind: "FX" }];
  for (const { source, quoteId } of list) {
    if (quoteId && source !== "Manual") requests.push({ id: quoteId, kind: source });
  }
  return requests;
}

/**
 * Quotes by id, served from the `quotes` table when younger than 15 minutes
 * (6 hours for funds) and refetched otherwise (or always, with `force`). "USDBRL" is the exchange rate.
 */
export async function getQuotes(
  ids: string[],
  options?: GetQuotesOptions,
): Promise<Record<string, Quote>> {
  const wanted = new Set(ids);
  const rows = await db
    .select({ source: assets.source, quoteId: assets.quoteId })
    .from(assets)
    .where(isNotNull(assets.quoteId));
  return getQuotesFor(
    quoteRequestsFor(rows).filter((r) => wanted.has(r.id)),
    options,
  );
}

/** Same as `getQuotes`, for callers that already know each id's kind. */
export function getQuotesFor(requests: QuoteRequest[], options?: GetQuotesOptions) {
  return getQuotesWith(dbStore, defaultFetcher(), requests, options);
}

/** Every quote id in use: all assets' quoteIds plus the exchange rate. */
export async function allQuoteIds(): Promise<string[]> {
  const rows = await db.select({ source: assets.source, quoteId: assets.quoteId }).from(assets);
  return [...new Set(quoteRequestsFor(rows).map((r) => r.id))];
}
