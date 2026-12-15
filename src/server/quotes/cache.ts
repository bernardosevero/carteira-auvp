import type { Quote } from "@/domain/types";
import type { QuoteFetcher, QuoteRequest } from "./providers";

/** Quotes younger than this are served from the `quotes` table. */
export const QUOTE_TTL_MS = 15 * 60 * 1000;
/** CVM publishes funds once a day, in a file of several MB. */
export const FUND_QUOTE_TTL_MS = 6 * 60 * 60 * 1000;

export interface QuoteStore {
  read(ids: string[]): Promise<Quote[]>;
  /** Inserts or replaces the rows (by id). */
  write(quotes: Quote[]): Promise<void>;
}

export interface GetQuotesOptions {
  /** Refetch everything, ignoring the cache. */
  force?: boolean;
  now?: Date;
}

/**
 * Reads the stored quotes and refetches the stale ones (or all, with `force`).
 * A failed fetch keeps the previous price and records status "error" (its
 * `updatedAt` is kept, so it is retried next time).
 */
export async function getQuotesWith(
  store: QuoteStore,
  fetcher: QuoteFetcher,
  requests: QuoteRequest[],
  { force = false, now = new Date() }: GetQuotesOptions = {},
): Promise<Record<string, Quote>> {
  const unique = [...new Map(requests.map((r) => [r.id, r])).values()];
  const stored = new Map((await store.read(unique.map((r) => r.id))).map((q) => [q.id, q]));

  const stale = unique.filter((r) => {
    const quote = stored.get(r.id);
    return (
      force ||
      !quote ||
      quote.status !== "ok" ||
      now.getTime() - quote.updatedAt.getTime() >=
        (r.kind === "Fund" ? FUND_QUOTE_TTL_MS : QUOTE_TTL_MS)
    );
  });

  if (stale.length > 0) {
    const fetched = await fetcher(stale);
    const updates: Quote[] = [];
    for (const { id } of stale) {
      const result = fetched.get(id);
      const previous = stored.get(id);
      if (result && !(result instanceof Error)) {
        updates.push({ id, ...result, updatedAt: now, status: "ok" });
      } else if (previous) {
        updates.push({ ...previous, status: "error" });
      }
    }
    if (updates.length > 0) await store.write(updates);
    for (const quote of updates) stored.set(quote.id, quote);
  }

  return Object.fromEntries(
    unique.flatMap((r) => (stored.has(r.id) ? [[r.id, stored.get(r.id)!]] : [])),
  );
}
