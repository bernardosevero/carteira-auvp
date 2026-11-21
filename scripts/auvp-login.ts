import "dotenv/config";
import { homedir } from "node:os";
import { join } from "node:path";
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { dbCredentialStore } from "../src/server/auvp/credentials";
import { encryptSecret, parseSecretKey } from "../src/server/auvp/crypto";
import { hasSessionCookies, jwtExpiry } from "../src/server/auvp/headers";
import { MODULES, type CredentialModule } from "../src/server/auvp/modules";

// Runs on the owner's computer (#19): opens Chromium with a persistent profile, waits for the
// AUVP login (SSO), captures each product's session and saves it encrypted in the database.
// Usage: npm run auvp:login [-- finance analytics community portfolio]
// Needs DATABASE_URL (the same database as the app) and AUVP_SECRET_KEY (the same key as Vercel).

const PROFILE_DIR =
  process.env.AUVP_PROFILE_DIR ?? join(homedir(), ".carteira-auvp", "auvp-profile");
const LOGIN_TIMEOUT_MS = 5 * 60_000;

type Captured = { secret: string; expiresAt: Date | null };

const SITES: Record<CredentialModule, string> = {
  finance: "https://financas.auvp.com.br/",
  analytics: "https://analitica.auvp.com.br/",
  community: "https://comunidade.auvp.com.br/",
  portfolio: "https://ferramentas.auvp.com.br/carteira",
};

/** Polls until `read` returns something or the time is up (the user may be typing the password). */
async function waitFor<T>(
  page: Page,
  read: () => Promise<T | undefined>,
  timeoutMs: number,
): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !page.isClosed()) {
    const value = await read().catch(() => undefined);
    if (value) return value;
    await page.waitForTimeout(1000);
  }
  return undefined;
}

async function cookieHeader(context: BrowserContext, url: string) {
  const cookies = await context.cookies(url);
  const header = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
  // Earliest expiry among persistent cookies (-1 = session cookie).
  const expiries = cookies.filter((c) => c.expires > 0).map((c) => c.expires * 1000);
  return { header, expiresAt: expiries.length ? new Date(Math.min(...expiries)) : null };
}

const CAPTURE: Record<
  CredentialModule,
  (context: BrowserContext, page: Page) => Promise<Captured | undefined>
> = {
  finance: async (context) => {
    const token = (await context.cookies(SITES.finance)).find(
      (c) => c.name === "accessToken",
    )?.value;
    return token ? { secret: token, expiresAt: jwtExpiry(token) } : undefined;
  },
  analytics: async (context) => {
    const { header, expiresAt } = await cookieHeader(context, SITES.analytics);
    return hasSessionCookies("analytics", header) ? { secret: header, expiresAt } : undefined;
  },
  community: async (context) => {
    const { header, expiresAt } = await cookieHeader(context, SITES.community);
    return hasSessionCookies("community", header) ? { secret: header, expiresAt } : undefined;
  },
  portfolio: async (_context, page) => {
    const raw = await page.evaluate(() => localStorage.getItem("auvp-web@token"));
    // The site may store it JSON-encoded ("\"eyJ...\"").
    const token = raw?.replace(/^"|"$/g, "");
    return token ? { secret: token, expiresAt: jwtExpiry(token) } : undefined;
  },
};

async function main() {
  const key = parseSecretKey(process.env.AUVP_SECRET_KEY);
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida");
  const requested = process.argv.slice(2) as CredentialModule[];
  const modules = requested.length ? requested : (Object.keys(SITES) as CredentialModule[]);
  for (const m of modules) if (!(m in SITES)) throw new Error(`Módulo desconhecido: ${m}`);

  const client = postgres(process.env.DATABASE_URL, { max: 1 });
  const store = dbCredentialStore(drizzle(client, { casing: "snake_case" }));
  const context = await chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    viewport: null,
  });
  const page = context.pages()[0] ?? (await context.newPage());
  const results: string[] = [];

  try {
    for (const target of modules) {
      const label = MODULES[target].label;
      console.log(`\n→ ${label}: abrindo ${SITES[target]} — faça login na janela se for pedido.`);
      await page.goto(SITES[target], { waitUntil: "domcontentloaded" }).catch(() => undefined);
      const captured = await waitFor(page, () => CAPTURE[target](context, page), LOGIN_TIMEOUT_MS);
      if (!captured) {
        results.push(`✗ ${label}: sessão não encontrada (tempo esgotado)`);
        continue;
      }
      await store.save({
        module: target,
        ciphertext: encryptSecret(captured.secret, key),
        expiresAt: captured.expiresAt,
        updatedAt: new Date(),
      });
      const until = captured.expiresAt
        ? ` (expira ${captured.expiresAt.toLocaleString("pt-BR")})`
        : "";
      results.push(`✓ ${label}: sessão salva${until}`);
    }
  } finally {
    await context.close();
    await client.end();
  }
  console.log(`\n${results.join("\n")}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
