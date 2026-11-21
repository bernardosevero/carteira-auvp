import balanceHglg11 from "./fixtures/balance-HGLG11.json";
import balanceWege3 from "./fixtures/balance-WEGE3.json";
import codesHglg11 from "./fixtures/codes-HGLG11.json";
import codesNotFound from "./fixtures/codes-not-found.json";
import codesWege3 from "./fixtures/codes-WEGE3.json";
import dividendsHglg11 from "./fixtures/dividends-HGLG11.json";
import dividendsWege3 from "./fixtures/dividends-WEGE3.json";

// E2E=true: Analítica answered from the real responses captured from a real session, never the network.
// The credential check still runs against the e2e database (sessions encrypted with E2E_AUVP_KEY),
// so the tests can also exercise "not connected" and "expired".

/** Fixed key for the e2e database only (E2E is never on in production). */
export const E2E_AUVP_KEY = Buffer.alloc(32, 7);

/** Real responses by ticker; any other ticker is "Asset not found", like the live API. */
export const ANALYTICS_FIXTURES: Record<
  string,
  { codes: unknown; balance: unknown; dividends: unknown }
> = {
  WEGE3: { codes: codesWege3, balance: balanceWege3, dividends: dividendsWege3 },
  HGLG11: { codes: codesHglg11, balance: balanceHglg11, dividends: dividendsHglg11 },
};

/** Tickers whose request simulates an Analítica timeout. */
export const FAKE_TIMEOUT_TICKERS = ["TIMEOUT3"];

export const fakeAnalyticsFetch: typeof fetch = async (input) => {
  const url = new URL(input instanceof Request ? input.url : input.toString());
  const ticker = url.searchParams.get("code") ?? url.searchParams.get("codes") ?? "";
  if (FAKE_TIMEOUT_TICKERS.includes(ticker)) throw new DOMException("timeout", "TimeoutError");
  const fixture = ANALYTICS_FIXTURES[ticker];
  const body =
    url.pathname === "/api/codes"
      ? (fixture?.codes ?? codesNotFound)
      : url.pathname === "/api/balance"
        ? (fixture?.balance ?? { [ticker]: {} })
        : url.pathname === "/api/dividends"
          ? (fixture?.dividends ?? { data: [], dividends: [] })
          : null;
  return body === null
    ? Response.json({ error: "not faked" }, { status: 404 })
    : Response.json(body);
};
