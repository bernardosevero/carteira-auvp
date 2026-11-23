import { MODULES, type AuvpModule } from "./modules";

// Headers that make our server look like the AUVP site calling its own API.

const BROWSER_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

/** "a=1; b=2" → { a: "1", b: "2" } (values kept verbatim). */
export function parseCookieHeader(cookie: string): Record<string, string> {
  const pairs: Record<string, string> = {};
  for (const segment of cookie.split(";")) {
    const eq = segment.indexOf("=");
    if (eq <= 0) continue;
    pairs[segment.slice(0, eq).trim()] = segment.slice(eq + 1).trim();
  }
  return pairs;
}

/** The Analítica expects the XSRF cookie echoed in `X-XSRF-TOKEN` (URL-decoded). */
export function xsrfTokenFromCookie(cookie: string): string | undefined {
  const pairs = parseCookieHeader(cookie);
  // Not "next-auth.csrf-token": that one is NextAuth's own "token|hash" pair.
  const names = Object.keys(pairs);
  const name =
    names.find((n) => n.toLowerCase().includes("xsrf")) ??
    names.find((n) => ["csrf", "csrf-token", "_csrf"].includes(n.toLowerCase()));
  if (!name || !pairs[name]) return undefined;
  try {
    return decodeURIComponent(pairs[name]);
  } catch {
    return pairs[name];
  }
}

/** Session cookies that prove the login went through, per cookie-based module. */
export const SESSION_COOKIES = {
  analytics: ["analitica-token", "kc-id-token"],
  community: ["ips4_member_id", "ips4_login_key"],
} as const;

export function hasSessionCookies(module: keyof typeof SESSION_COOKIES, cookie: string): boolean {
  const names = Object.keys(parseCookieHeader(cookie));
  // Analítica: any of them; Comunidade (IPS): both.
  return module === "analytics"
    ? SESSION_COOKIES.analytics.some((n) => names.includes(n))
    : SESSION_COOKIES.community.every((n) => names.includes(n));
}

export function buildHeaders(
  module: AuvpModule,
  credential: string | undefined,
  { json = false }: { json?: boolean } = {},
): Record<string, string> {
  const config = MODULES[module];
  const headers: Record<string, string> = {
    accept: module === "community" ? "*/*" : "application/json, text/plain, */*",
    "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
    origin: config.origin,
    referer: `${config.origin}/`,
    "user-agent": BROWSER_UA,
    "sec-fetch-dest": "empty",
    "sec-fetch-mode": "cors",
    "sec-fetch-site": config.fetchSite,
  };
  if (json) headers["content-type"] = "application/json";
  if (module === "dictionary") headers.referer = `${config.origin}/dicion%C3%A1rio/`;
  if (!credential) return headers;

  if (config.auth === "bearer") {
    headers.authorization = `Bearer ${credential.replace(/^Bearer\s+/i, "")}`;
  } else if (config.auth === "cookie") {
    headers.cookie = credential;
    const xsrf = module === "analytics" ? xsrfTokenFromCookie(credential) : undefined;
    if (xsrf) headers["x-xsrf-token"] = xsrf;
  }
  return headers;
}

/** `exp` of a JWT bearer token, or null when the token is not a JWT. */
export function jwtExpiry(token: string): Date | null {
  const payload = token.replace(/^Bearer\s+/i, "").split(".")[1];
  if (!payload) return null;
  try {
    const { exp } = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      exp?: unknown;
    };
    return typeof exp === "number" ? new Date(exp * 1000) : null;
  } catch {
    return null;
  }
}
