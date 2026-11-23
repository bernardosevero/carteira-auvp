import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { AuvpError, buildUrl, createAuvpClient } from "./client";
import type { CredentialStore, StoredCredential } from "./credentials";
import { decryptSecret, encryptSecret, parseSecretKey } from "./crypto";
import { buildHeaders, hasSessionCookies, jwtExpiry, xsrfTokenFromCookie } from "./headers";
import { errorResponse } from "./http";
import type { CredentialModule } from "./modules";

const KEY = randomBytes(32);
const NOW = new Date("2026-10-30T12:00:00Z");

const jwt = (payload: object) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;

describe("crypto", () => {
  it("round-trips and uses a fresh IV each time", () => {
    const a = encryptSecret("cookie=1", KEY);
    expect(decryptSecret(a, KEY)).toBe("cookie=1");
    expect(encryptSecret("cookie=1", KEY)).not.toBe(a);
  });

  it("fails with a wrong key or a tampered payload", () => {
    const payload = encryptSecret("segredo", KEY);
    expect(() => decryptSecret(payload, randomBytes(32))).toThrow();
    const parts = payload.split(".");
    parts[3] = Buffer.from("outro").toString("base64url");
    expect(() => decryptSecret(parts.join("."), KEY)).toThrow();
  });

  it("requires a 32-byte base64 key", () => {
    expect(() => parseSecretKey(undefined)).toThrow("AUVP_SECRET_KEY não definida");
    expect(() => parseSecretKey(Buffer.alloc(16).toString("base64"))).toThrow("32 bytes");
    expect(parseSecretKey(KEY.toString("base64"))).toEqual(KEY);
  });
});

describe("headers", () => {
  it("sends Bearer to Finanças and Carteira", () => {
    expect(buildHeaders("finance", "abc").authorization).toBe("Bearer abc");
    expect(buildHeaders("portfolio", "Bearer xyz")).toMatchObject({
      authorization: "Bearer xyz",
      origin: "https://ferramentas.auvp.com.br",
      "sec-fetch-site": "same-site",
    });
  });

  it("sends the cookie and the decoded XSRF token to the Analítica, ignoring NextAuth's csrf cookie", () => {
    const cookie = "next-auth.csrf-token=abc%7Chash; analitica-token=t; XSRF-TOKEN=a%2Bb";
    expect(xsrfTokenFromCookie(cookie)).toBe("a+b");
    expect(buildHeaders("analytics", cookie)).toMatchObject({ cookie, "x-xsrf-token": "a+b" });
    expect(xsrfTokenFromCookie("next-auth.csrf-token=abc%7Chash")).toBeUndefined();
  });

  it("sends only the cookie to the Comunidade and nothing to the Dicionário", () => {
    const community = buildHeaders("community", "ips4_member_id=1; ips4_login_key=k");
    expect(community.cookie).toBe("ips4_member_id=1; ips4_login_key=k");
    expect(community["x-xsrf-token"]).toBeUndefined();
    const dictionary = buildHeaders("dictionary", undefined);
    expect(dictionary.cookie).toBeUndefined();
    expect(dictionary.authorization).toBeUndefined();
  });

  it("recognizes session cookies", () => {
    expect(hasSessionCookies("analytics", "kc-id-token=1")).toBe(true);
    expect(hasSessionCookies("analytics", "XSRF-TOKEN=1")).toBe(false);
    expect(hasSessionCookies("community", "ips4_member_id=1")).toBe(false);
    expect(hasSessionCookies("community", "ips4_member_id=1; ips4_login_key=2")).toBe(true);
  });

  it("reads the JWT expiry", () => {
    expect(jwtExpiry(jwt({ exp: 1_800_000_000 }))).toEqual(new Date(1_800_000_000_000));
    expect(jwtExpiry("not-a-jwt")).toBeNull();
  });
});

describe("buildUrl", () => {
  it("joins path and query on the module's host", () => {
    expect(buildUrl("analytics", "/api/codes", { code: "WEGE3", x: undefined }).toString()).toBe(
      "https://analitica.auvp.com.br/api/codes?code=WEGE3",
    );
  });

  it.each(["api/codes", "//evil.com/x", "/api/../../x", "/a\\b"])("refuses %s", (path) => {
    expect(() => buildUrl("analytics", path)).toThrow(AuvpError);
  });
});

function memoryStore(rows: Partial<Record<CredentialModule, Partial<StoredCredential>>> = {}) {
  const data = new Map<CredentialModule, StoredCredential>(
    Object.entries(rows).map(([module, row]) => [
      module as CredentialModule,
      {
        module: module as CredentialModule,
        ciphertext: "",
        expiresAt: null,
        updatedAt: NOW,
        rejectedAt: null,
        ...row,
      },
    ]),
  );
  const store: CredentialStore = {
    read: async (m) => data.get(m),
    readAll: async () => [...data.values()],
    save: async (c) => void data.set(c.module, { ...c, rejectedAt: null }),
    markRejected: async (m, at) => void data.set(m, { ...data.get(m)!, rejectedAt: at }),
  };
  return { store, data };
}

const connected = (secret: string, extra: Partial<StoredCredential> = {}) => ({
  ciphertext: encryptSecret(secret, KEY),
  ...extra,
});

function setup(
  rows: Parameters<typeof memoryStore>[0],
  respond: () => Response | Promise<Response>,
) {
  const { store, data } = memoryStore(rows);
  const fetch = vi.fn<typeof globalThis.fetch>(async () => respond());
  const client = createAuvpClient({ store, key: KEY, fetch, now: () => NOW });
  return { client, fetch, data };
}

describe("client", () => {
  it("calls the API with the decrypted credential and parses JSON", async () => {
    const { client, fetch } = setup(
      { analytics: connected("analitica-token=t; XSRF-TOKEN=x") },
      () => Response.json({ code: "WEGE3" }),
    );
    await expect(client.get("analytics", "/api/codes", { code: "WEGE3" })).resolves.toEqual({
      code: "WEGE3",
    });
    const [url, init] = fetch.mock.calls[0];
    expect(String(url)).toBe("https://analitica.auvp.com.br/api/codes?code=WEGE3");
    expect(init?.headers).toMatchObject({
      cookie: "analitica-token=t; XSRF-TOKEN=x",
      "x-xsrf-token": "x",
    });
  });

  it("returns text when AUVP does not answer JSON", async () => {
    const { client } = setup(
      { community: connected("c") },
      () => new Response("<html>", { headers: { "content-type": "text/html" } }),
    );
    await expect(client.get("community", "/")).resolves.toBe("<html>");
  });

  it("calls the public dictionary without a credential", async () => {
    const { client, fetch } = setup({}, () => Response.json([]));
    await client.get("dictionary", "/dictionary", { query: "dividendo" });
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("is read-only: refuses writes except the Analítica BFF", async () => {
    const { client, fetch } = setup(
      { finance: connected("t"), analytics: connected("analitica-token=t") },
      () => Response.json({}),
    );
    await expect(
      client.request({ module: "finance", method: "POST", path: "/transactions/manual" }),
    ).rejects.toMatchObject({ code: "read_only" });
    await client.request({
      module: "analytics",
      method: "POST",
      path: "/api/bff",
      query: { key: "home-rankings" },
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1]?.body).toBe("{}");
  });

  it("asks for a login when there is no credential or it expired, without calling AUVP", async () => {
    const { client, fetch } = setup(
      { portfolio: connected("t", { expiresAt: new Date("2026-10-30T11:00:00Z") }) },
      () => Response.json({}),
    );
    await expect(client.get("finance", "/users")).rejects.toMatchObject({ code: "not_connected" });
    await expect(client.get("portfolio", "/x")).rejects.toMatchObject({
      code: "expired",
      message: expect.stringContaining("npm run auvp:login"),
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("marks the credential as rejected on 401/403", async () => {
    const { client, data } = setup(
      { finance: connected("t") },
      () => new Response("no", { status: 401 }),
    );
    await expect(client.get("finance", "/users")).rejects.toMatchObject({
      code: "expired",
      status: 401,
    });
    expect(data.get("finance")?.rejectedAt).toEqual(NOW);
    expect((await client.status()).find((s) => s.module === "finance")).toMatchObject({
      connected: true,
      expired: true,
    });
  });

  it("turns other errors into typed errors", async () => {
    const http = setup({ finance: connected("t") }, () => new Response("boom", { status: 500 }));
    await expect(http.client.get("finance", "/users")).rejects.toMatchObject({
      code: "http",
      status: 500,
      body: "boom",
    });
    const network = setup({ finance: connected("t") }, () =>
      Promise.reject(new TypeError("fetch failed")),
    );
    await expect(network.client.get("finance", "/users")).rejects.toMatchObject({
      code: "network",
    });
    const timeout = setup({ finance: connected("t") }, () =>
      Promise.reject(new DOMException("t", "TimeoutError")),
    );
    await expect(timeout.client.get("finance", "/users")).rejects.toMatchObject({
      code: "timeout",
    });
  });

  it("reports the status of every module", async () => {
    const { client } = setup(
      { analytics: connected("a", { expiresAt: new Date("2026-11-30T00:00:00Z") }) },
      () => Response.json({}),
    );
    const status = await client.status();
    expect(status.map((s) => s.module)).toEqual(["finance", "analytics", "community", "portfolio"]);
    expect(status[0]).toMatchObject({ connected: false, expired: false });
    expect(status[1]).toMatchObject({ label: "Analítica", connected: true, expired: false });
  });
});

describe("errorResponse", () => {
  it("maps codes to HTTP statuses", async () => {
    expect(errorResponse(new AuvpError("not_connected", "x")).status).toBe(409);
    expect(errorResponse(new AuvpError("read_only", "x")).status).toBe(405);
    const res = errorResponse(new AuvpError("http", "x", 500, "boom"));
    expect(res.status).toBe(502);
    await expect(res.json()).resolves.toMatchObject({
      error: "http",
      upstreamStatus: 500,
      upstreamBody: "boom",
    });
  });

  it("rethrows unexpected errors", () => {
    expect(() => errorResponse(new Error("bug"))).toThrow("bug");
  });
});
