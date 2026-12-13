import { unstable_rethrow } from "next/navigation";
import { USDBRL_QUOTE_ID, type Currency } from "@/domain/types";
import { FAKE_PRICES } from "./fake-prices";

/** What to fetch: an asset's quoteId and where it trades ("FX" = the USD/BRL rate). */
export type QuoteKind = "B3" | "US" | "Crypto" | "FX";
export interface QuoteRequest {
  id: string;
  kind: QuoteKind;
}

export interface FetchedQuote {
  price: number;
  currency: Currency;
  provider: string;
}

/** Result per id: the quote, or the error that prevented it. */
export type FetchResult = Map<string, FetchedQuote | Error>;
export type QuoteFetcher = (requests: QuoteRequest[]) => Promise<FetchResult>;

type Fetch = typeof fetch;

export class HttpError extends Error {
  constructor(
    readonly provider: string,
    readonly status: number,
  ) {
    super(`${provider}: HTTP ${status}`);
  }
}

const FETCH_TIMEOUT_MS = 8000;

/**
 * brapi answers 429 ("limite de requisições simultâneas") to parallel requests. With 29 tickers,
 * 2 at a time took ~2.5s with at most one 429 (served by the Yahoo fallback); 1 at a time, ~5s.
 */
export const BRAPI_CONCURRENCY = 2;

// Yahoo rejects requests without a browser-like User-Agent.
const YAHOO_HEADERS = { "User-Agent": "Mozilla/5.0 (compatible; carteira-auvp/1.0)" };

async function getJson(
  fetchFn: Fetch,
  provider: string,
  url: string,
  init?: RequestInit,
): Promise<unknown> {
  const res = await fetchFn(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!res.ok) throw new HttpError(provider, res.status);
  return res.json();
}

function positive(value: unknown, provider: string, id: string): number {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0)
    throw new Error(`${provider}: sem preço para ${id}`);
  return n;
}

function currencyOf(value: unknown, fallback: Currency): Currency {
  return value === "USD" || value === "BRL" ? value : fallback;
}

/** brapi (B3). The token goes in a header so it never shows up in URLs or logs. */
export async function fetchBrapi(
  fetchFn: Fetch,
  ticker: string,
  token: string | undefined,
): Promise<FetchedQuote> {
  const data = (await getJson(
    fetchFn,
    "brapi",
    `https://brapi.dev/api/quote/${encodeURIComponent(ticker)}`,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    },
  )) as { results?: { regularMarketPrice?: unknown; currency?: unknown }[] };
  const result = data.results?.[0];
  return {
    price: positive(result?.regularMarketPrice, "brapi", ticker),
    currency: currencyOf(result?.currency, "BRL"),
    provider: "brapi",
  };
}

/** Yahoo Finance chart API (US, and B3 fallback with the `.SA` suffix). */
export async function fetchYahoo(
  fetchFn: Fetch,
  symbol: string,
  fallbackCurrency: Currency,
): Promise<FetchedQuote> {
  const data = (await getJson(
    fetchFn,
    "yahoo",
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`,
    { headers: YAHOO_HEADERS },
  )) as { chart?: { result?: { meta?: { regularMarketPrice?: unknown; currency?: unknown } }[] } };
  const meta = data.chart?.result?.[0]?.meta;
  return {
    price: positive(meta?.regularMarketPrice, "yahoo", symbol),
    currency: currencyOf(meta?.currency, fallbackCurrency),
    provider: "yahoo",
  };
}

/** CoinGecko, in BRL, all ids in one request. */
export async function fetchCoinGecko(fetchFn: Fetch, ids: string[]): Promise<FetchResult> {
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${ids.map(encodeURIComponent).join(",")}&vs_currencies=brl`;
  const data = (await getJson(fetchFn, "coingecko", url)) as Record<
    string,
    { brl?: unknown } | undefined
  >;
  const result: FetchResult = new Map();
  for (const id of ids) {
    try {
      result.set(id, {
        price: positive(data[id]?.brl, "coingecko", id),
        currency: "BRL",
        provider: "coingecko",
      });
    } catch (error) {
      result.set(id, error as Error);
    }
  }
  return result;
}

/** AwesomeAPI USD-BRL (uses `bid`). */
export async function fetchUsdBrl(fetchFn: Fetch): Promise<FetchedQuote> {
  const data = (await getJson(
    fetchFn,
    "awesomeapi",
    "https://economia.awesomeapi.com.br/json/last/USD-BRL",
  )) as {
    USDBRL?: { bid?: unknown };
  };
  return {
    price: positive(data.USDBRL?.bid, "awesomeapi", USDBRL_QUOTE_ID),
    currency: "BRL",
    provider: "awesomeapi",
  };
}

/**
 * Settles a provider call; failures are logged (they only carry provider and status, never the token).
 * Next's own signals (a no-store fetch while it probes a route for prerendering) go back to Next.
 */
const settle = async <T>(id: string, promise: Promise<T>): Promise<T | Error> => {
  try {
    return await promise;
  } catch (error) {
    unstable_rethrow(error);
    const err = error instanceof Error ? error : new Error(String(error));
    console.warn(`[quotes] ${id}: ${err.message}`);
    return err;
  }
};

/** Runs at most `max` tasks at a time. */
function limiter(max: number) {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
      return await task();
    } finally {
      active--;
      waiting.shift()?.();
    }
  };
}

/**
 * Real providers: B3 → brapi (Yahoo `.SA` on error/429), US → Yahoo, Crypto → CoinGecko,
 * FX → AwesomeAPI (Yahoo `USDBRL=X` on error).
 */
export function liveFetcher(
  fetchFn: Fetch = fetch,
  brapiToken = process.env.BRAPI_TOKEN,
): QuoteFetcher {
  return async (requests) => {
    const result: FetchResult = new Map();
    const crypto = requests.filter((r) => r.kind === "Crypto").map((r) => r.id);
    const brapiSlot = limiter(BRAPI_CONCURRENCY);

    const single = requests
      .filter((r) => r.kind !== "Crypto")
      .map(async ({ id, kind }) => {
        let quote: FetchedQuote | Error;
        if (kind === "B3") {
          quote = await settle(
            id,
            brapiSlot(() => fetchBrapi(fetchFn, id, brapiToken)),
          );
          if (quote instanceof Error)
            quote = await settle(id, fetchYahoo(fetchFn, `${id}.SA`, "BRL"));
        } else if (kind === "US") {
          quote = await settle(id, fetchYahoo(fetchFn, id, "USD"));
        } else {
          quote = await settle(id, fetchUsdBrl(fetchFn));
          if (quote instanceof Error)
            quote = await settle(id, fetchYahoo(fetchFn, "USDBRL=X", "BRL"));
        }
        result.set(id, quote);
      });

    const batch = crypto.length
      ? settle(crypto.join(","), fetchCoinGecko(fetchFn, crypto)).then((r) => {
          for (const id of crypto)
            result.set(id, r instanceof Error ? r : (r.get(id) ?? new Error(`coingecko: ${id}`)));
        })
      : Promise.resolve();

    await Promise.all([...single, batch]);
    return result;
  };
}

/** QUOTES_PROVIDER=fake: fixed prices, no network. */
export const fakeFetcher: QuoteFetcher = async (requests) =>
  new Map(
    requests.map(({ id }) => {
      const fake = FAKE_PRICES[id];
      return [id, fake ? { ...fake, provider: "fake" } : new Error(`fake: sem preço para ${id}`)];
    }),
  );

export function defaultFetcher(
  env: Record<string, string | undefined> = process.env,
): QuoteFetcher {
  return env.QUOTES_PROVIDER === "fake" ? fakeFetcher : liveFetcher();
}
