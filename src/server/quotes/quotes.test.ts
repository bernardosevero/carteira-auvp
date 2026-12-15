import { deflateRawSync } from "node:zlib";
import { DynamicServerError } from "next/dist/client/components/hooks-server-context";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Quote } from "@/domain/types";
import { FUND_QUOTE_TTL_MS, getQuotesWith, QUOTE_TTL_MS, type QuoteStore } from "./cache";
import {
  BRAPI_CONCURRENCY,
  defaultFetcher,
  fakeFetcher,
  fetchCvm,
  liveFetcher,
  type QuoteRequest,
} from "./providers";

const NOW = new Date("2026-10-29T12:00:00Z");
const TOKEN = "segredo-brapi";

function memoryStore(initial: Quote[] = []): QuoteStore & { rows: Map<string, Quote> } {
  const rows = new Map(initial.map((q) => [q.id, q]));
  return {
    rows,
    read: async (ids) => ids.flatMap((id) => (rows.has(id) ? [rows.get(id)!] : [])),
    write: async (quotes) => {
      for (const q of quotes) rows.set(q.id, q);
    },
  };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Mocked fetch answering by URL prefix; records every call. */
function mockFetch(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = Object.keys(routes).find((prefix) => url.startsWith(prefix));
    if (!match) throw new Error(`unexpected fetch: ${url}`);
    return routes[match]();
  });
}

const BRAPI = "https://brapi.dev/api/quote/";
const YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/";
const COINGECKO = "https://api.coingecko.com/api/v3/simple/price";
const AWESOME = "https://economia.awesomeapi.com.br/json/last/USD-BRL";

const yahoo = (price: number, currency: string) =>
  json({ chart: { result: [{ meta: { regularMarketPrice: price, currency } }] } });

describe("live providers", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fetches each provider", async () => {
    const fetchFn = mockFetch({
      [`${BRAPI}ITSA4`]: () =>
        json({ results: [{ symbol: "ITSA4", regularMarketPrice: 13.39, currency: "BRL" }] }),
      [`${YAHOO}VOO`]: () => yahoo(698.58, "USD"),
      [COINGECKO]: () => json({ bitcoin: { brl: 428064 }, ethereum: { brl: 12410.26 } }),
      [AWESOME]: () => json({ USDBRL: { bid: "5.3716" } }),
    });
    const requests: QuoteRequest[] = [
      { id: "ITSA4", kind: "B3" },
      { id: "VOO", kind: "US" },
      { id: "bitcoin", kind: "Crypto" },
      { id: "ethereum", kind: "Crypto" },
      { id: "USDBRL", kind: "FX" },
    ];
    const result = await liveFetcher(fetchFn as typeof fetch, TOKEN)(requests);

    expect(Object.fromEntries(result)).toEqual({
      ITSA4: { price: 13.39, currency: "BRL", provider: "brapi" },
      VOO: { price: 698.58, currency: "USD", provider: "yahoo" },
      bitcoin: { price: 428064, currency: "BRL", provider: "coingecko" },
      ethereum: { price: 12410.26, currency: "BRL", provider: "coingecko" },
      USDBRL: { price: 5.3716, currency: "BRL", provider: "awesomeapi" },
    });
    // CoinGecko in one batch, in BRL.
    const urls = fetchFn.mock.calls.map(([u]) => String(u));
    expect(urls.filter((u) => u.startsWith(COINGECKO))).toEqual([
      `${COINGECKO}?ids=bitcoin,ethereum&vs_currencies=brl`,
    ]);
  });

  it("sends the brapi token only in a header, and Yahoo with a User-Agent", async () => {
    const fetchFn = mockFetch({
      [BRAPI]: () => json({ results: [{ regularMarketPrice: 1 }] }),
      [YAHOO]: () => yahoo(1, "USD"),
    });
    await liveFetcher(
      fetchFn as typeof fetch,
      TOKEN,
    )([
      { id: "ITSA4", kind: "B3" },
      { id: "VOO", kind: "US" },
    ]);
    const calls = fetchFn.mock.calls as unknown as [string, RequestInit][];
    const brapi = calls.find(([u]) => u.startsWith(BRAPI))!;
    expect(brapi[0]).not.toContain(TOKEN);
    expect(brapi[1].headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
    const yahooCall = calls.find(([u]) => u.startsWith(YAHOO))!;
    expect((yahooCall[1].headers as Record<string, string>)["User-Agent"]).toBeTruthy();
  });

  it("falls back to Yahoo (.SA) when brapi answers 429", async () => {
    const fetchFn = mockFetch({
      [BRAPI]: () => json({ error: true }, 429),
      [`${YAHOO}ITSA4.SA`]: () => yahoo(13.5, "BRL"),
    });
    const result = await liveFetcher(fetchFn as typeof fetch, TOKEN)([{ id: "ITSA4", kind: "B3" }]);
    expect(result.get("ITSA4")).toEqual({ price: 13.5, currency: "BRL", provider: "yahoo" });
  });

  it("returns an error when every provider fails, and logs each failure without the token", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchFn = mockFetch({ [BRAPI]: () => json({}, 500), [YAHOO]: () => json({}, 500) });
    const result = await liveFetcher(fetchFn as typeof fetch, TOKEN)([{ id: "ITSA4", kind: "B3" }]);
    expect(result.get("ITSA4")).toBeInstanceOf(Error);
    expect(String(result.get("ITSA4"))).not.toContain(TOKEN);
    expect(warn.mock.calls.map(([m]) => m)).toEqual([
      "[quotes] ITSA4: brapi: HTTP 500",
      "[quotes] ITSA4: yahoo: HTTP 500",
    ]);
  });

  it("hands Next's dynamic-usage signal back instead of logging it as a failure", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const signal = new DynamicServerError("Route / couldn't be rendered statically");
    const fetchFn = vi.fn(async () => {
      throw signal;
    });
    await expect(
      liveFetcher(fetchFn as typeof fetch, TOKEN)([{ id: "ITSA4", kind: "B3" }]),
    ).rejects.toBe(signal);
    expect(warn).not.toHaveBeenCalled();
  });

  it(`sends at most ${BRAPI_CONCURRENCY} brapi requests at a time`, async () => {
    let active = 0;
    let peak = 0;
    const fetchFn = vi.fn(async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active--;
      return json({ results: [{ regularMarketPrice: 10 }] });
    });
    const tickers = ["ITSA4", "WEGE3", "B3SA3", "BBAS3", "TAEE4", "KLBN4", "SAPR11", "MGLU3"];
    const result = await liveFetcher(
      fetchFn as unknown as typeof fetch,
      TOKEN,
    )(tickers.map((id) => ({ id, kind: "B3" })));
    expect(peak).toBe(BRAPI_CONCURRENCY);
    expect(fetchFn).toHaveBeenCalledTimes(tickers.length);
    expect([...result.values()].every((q) => !(q instanceof Error) && q.provider === "brapi")).toBe(
      true,
    );
  });

  it("falls back to Yahoo (USDBRL=X) when AwesomeAPI fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchFn = mockFetch({
      [AWESOME]: () => json({}, 429),
      [`${YAHOO}USDBRL%3DX`]: () => yahoo(5.3849, "BRL"),
    });
    const result = await liveFetcher(
      fetchFn as typeof fetch,
      TOKEN,
    )([{ id: "USDBRL", kind: "FX" }]);
    expect(result.get("USDBRL")).toEqual({ price: 5.3849, currency: "BRL", provider: "yahoo" });
  });
});

describe("fetchCvm (investment funds)", () => {
  const FUND = "11.222.333/0001-81";
  const OTHER = "44.555.666/0001-00";
  const CVM = "https://dados.cvm.gov.br/dados/FI/DOC/INF_DIARIO/DADOS/inf_diario_fi_";
  const HEADER =
    "TP_FUNDO_CLASSE;CNPJ_FUNDO_CLASSE;ID_SUBCLASSE;DT_COMPTC;VL_TOTAL;VL_QUOTA;VL_PATRIM_LIQ";
  const row = (cnpj: string, date: string, cota: string, subclass = "") =>
    `CLASSES - FIF;${cnpj};${subclass};${date};1000.00;${cota};1000.00`;

  /** A zip like CVM's: local header with name and extra field, one deflated CSV, then the directory. */
  const zip = (...rows: string[]) => {
    const name = Buffer.from("inf_diario_fi.csv");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(name.length, 26);
    header.writeUInt16LE(4, 28);
    const csv = deflateRawSync([HEADER, ...rows, ""].join("\r\n"));
    return new Response(
      Buffer.concat([header, name, Buffer.alloc(4), csv, Buffer.from("PK\x01\x02")]),
    );
  };
  const fetchAt = (routes: Record<string, () => Response>, ids = [FUND]) => {
    const fetchFn = mockFetch(routes);
    return {
      fetchFn,
      result: fetchCvm(fetchFn as typeof fetch, ids, new Date("2026-01-05T12:00:00Z")),
    };
  };

  it("takes the latest day's cota, whatever the row order, in one request", async () => {
    const { fetchFn, result } = fetchAt(
      {
        [`${CVM}202601.zip`]: () =>
          zip(
            row(FUND, "2026-01-02", "1.003609054341"),
            row(FUND, "2026-01-01", "1.000000000000"),
            row(OTHER, "2026-01-02", "25.5"),
          ),
      },
      [FUND, OTHER],
    );
    expect(Object.fromEntries(await result)).toEqual({
      [FUND]: { price: 1.003609054341, currency: "BRL", provider: "cvm" },
      [OTHER]: { price: 25.5, currency: "BRL", provider: "cvm" },
    });
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it("uses last month's file (across the year) when the month or the fund is not published yet", async () => {
    const december = () => zip(row(FUND, "2025-12-30", "1.5"));
    for (const january of [() => new Response("", { status: 404 }), () => zip()]) {
      const { result } = fetchAt({ [`${CVM}202601.zip`]: january, [`${CVM}202512.zip`]: december });
      expect((await result).get(FUND)).toMatchObject({ price: 1.5 });
    }
  });

  it("does not fall back to an old cota when CVM is down", async () => {
    const { fetchFn, result } = fetchAt({ [CVM]: () => new Response("", { status: 503 }) });
    await expect(result).rejects.toThrow("cvm: HTTP 503");
    expect(fetchFn).toHaveBeenCalledOnce();
  });

  it("gives an error, not a guess, for an unknown fund, a zero cota or several subclasses", async () => {
    for (const rows of [
      [],
      [row(FUND, "2026-01-02", "0")],
      [row(FUND, "2026-01-02", "1.1", "AAA"), row(FUND, "2026-01-02", "1.2", "BBB")],
    ]) {
      const { result } = fetchAt({ [CVM]: () => zip(...rows) });
      expect((await result).get(FUND)).toBeInstanceOf(Error);
    }
  });

  it("is what the live fetcher uses for funds", async () => {
    const fetchFn = mockFetch({ [CVM]: () => zip(row(FUND, "2026-01-02", "2")) });
    const result = await liveFetcher(fetchFn as typeof fetch, TOKEN)([{ id: FUND, kind: "Fund" }]);
    expect(result.get(FUND)).toMatchObject({ price: 2, provider: "cvm" });
  });
});

describe("getQuotesWith (15-minute cache)", () => {
  const stored = (
    id: string,
    price: number,
    ageMs: number,
    status: Quote["status"] = "ok",
  ): Quote => ({
    id,
    price,
    currency: "BRL",
    provider: "brapi",
    updatedAt: new Date(NOW.getTime() - ageMs),
    status,
  });
  const fixed = (price: number) =>
    vi.fn(
      async (reqs: QuoteRequest[]) =>
        new Map(reqs.map((r) => [r.id, { price, currency: "BRL" as const, provider: "fake" }])),
    );

  it("serves fresh quotes from the table and refetches stale or missing ones", async () => {
    const store = memoryStore([
      stored("ITSA4", 10, QUOTE_TTL_MS - 1000),
      stored("WEGE3", 40, QUOTE_TTL_MS + 1000),
    ]);
    const fetcher = fixed(99);
    const quotes = await getQuotesWith(
      store,
      fetcher,
      [
        { id: "ITSA4", kind: "B3" },
        { id: "WEGE3", kind: "B3" },
        { id: "B3SA3", kind: "B3" },
      ],
      { now: NOW },
    );
    expect(fetcher).toHaveBeenCalledWith([
      { id: "WEGE3", kind: "B3" },
      { id: "B3SA3", kind: "B3" },
    ]);
    expect(quotes.ITSA4.price).toBe(10);
    expect(quotes.WEGE3).toMatchObject({ price: 99, status: "ok", updatedAt: NOW });
    expect(store.rows.get("B3SA3")).toMatchObject({ price: 99, provider: "fake" });
  });

  it("does not call the network when everything is fresh; `force` refetches everything", async () => {
    const store = memoryStore([stored("ITSA4", 10, 0)]);
    const fetcher = fixed(11);
    await getQuotesWith(store, fetcher, [{ id: "ITSA4", kind: "B3" }], { now: NOW });
    expect(fetcher).not.toHaveBeenCalled();
    const quotes = await getQuotesWith(store, fetcher, [{ id: "ITSA4", kind: "B3" }], {
      now: NOW,
      force: true,
    });
    expect(fetcher).toHaveBeenCalledOnce();
    expect(quotes.ITSA4.price).toBe(11);
  });

  it("keeps a fund's quote for 6 hours", async () => {
    const store = memoryStore([
      stored("FRESH", 1, FUND_QUOTE_TTL_MS - 1000),
      stored("STALE", 1, FUND_QUOTE_TTL_MS),
    ]);
    const fetcher = fixed(2);
    const requests: QuoteRequest[] = [
      { id: "FRESH", kind: "Fund" },
      { id: "STALE", kind: "Fund" },
    ];
    await getQuotesWith(store, fetcher, requests, { now: NOW });
    expect(fetcher).toHaveBeenCalledWith([{ id: "STALE", kind: "Fund" }]);
  });

  it("keeps the previous price and records the error when fetching fails", async () => {
    const old = stored("ITSA4", 10, QUOTE_TTL_MS * 2);
    const store = memoryStore([old]);
    const failing = vi.fn(
      async (reqs: QuoteRequest[]) => new Map(reqs.map((r) => [r.id, new Error("down")])),
    );
    const quotes = await getQuotesWith(
      store,
      failing,
      [
        { id: "ITSA4", kind: "B3" },
        { id: "NOVO3", kind: "B3" },
      ],
      {
        now: NOW,
      },
    );
    expect(quotes.ITSA4).toEqual({ ...old, status: "error" });
    expect(store.rows.get("ITSA4")).toEqual({ ...old, status: "error" });
    expect(quotes.NOVO3).toBeUndefined();
  });
});

describe("fake provider", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses fixed prices without any network call", async () => {
    const spy = vi.fn();
    vi.stubGlobal("fetch", spy);
    const fetcher = defaultFetcher({ QUOTES_PROVIDER: "fake" });
    expect(fetcher).toBe(fakeFetcher);
    const result = await fetcher([
      { id: "ITSA4", kind: "B3" },
      { id: "VNQ", kind: "US" },
      { id: "USDBRL", kind: "FX" },
      { id: "XXXX3", kind: "B3" },
    ]);
    expect(result.get("ITSA4")).toEqual({ price: 13.39, currency: "BRL", provider: "fake" });
    expect(result.get("VNQ")).toEqual({ price: 92.69, currency: "USD", provider: "fake" });
    expect(result.get("USDBRL")).toEqual({ price: 5.3716, currency: "BRL", provider: "fake" });
    expect(result.get("XXXX3")).toBeInstanceOf(Error);
    expect(spy).not.toHaveBeenCalled();
  });
});
