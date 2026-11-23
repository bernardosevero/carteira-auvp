import "dotenv/config";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { createAuvpClient } from "../src/server/auvp/client";
import { dbCredentialStore } from "../src/server/auvp/credentials";
import { parseSecretKey } from "../src/server/auvp/crypto";
import { isAuvpModule } from "../src/server/auvp/modules";

// Prints the *shape* of an AUVP response (keys and types), never its values (#41), so the
// output can go into docs and issue comments. Values from AUVP are personal data (positions)
// or non-public content (question texts); only the fields named in --enum print their
// distinct values, and only for short enum-like strings (types, diagram keys, criteria).
// Usage: npx tsx scripts/auvp-shape.ts portfolio /auth/me [--enum type,diagram,criterias]
// Needs DATABASE_URL and AUVP_SECRET_KEY, like `npm run auvp:login`. GET only.

type Shape = string | { [key: string]: Shape } | Shape[];

const MAX_ENUM_LENGTH = 40;

function describe(value: unknown): Shape {
  if (value === null) return "null";
  if (Array.isArray(value)) {
    // One merged shape per array: element shapes differ only by optional keys.
    const merged = value.reduce<Shape | undefined>(
      (acc, item) => merge(acc, describe(item)),
      undefined,
    );
    return merged === undefined ? ["(empty)"] : [merged];
  }
  if (typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, describe(v)]),
    );
  }
  if (typeof value === "string") {
    if (/^[0-9a-f]{24}$/.test(value)) return "string(objectId)";
    if (!Number.isNaN(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}/.test(value)) return "string(date)";
    return "string";
  }
  return typeof value;
}

function merge(a: Shape | undefined, b: Shape): Shape {
  if (a === undefined) return b;
  if (typeof a === "string" || typeof b === "string" || Array.isArray(a) || Array.isArray(b)) {
    if (JSON.stringify(a) === JSON.stringify(b)) return a;
    if (Array.isArray(a) && Array.isArray(b)) return [merge(a[0], b[0])];
    const types = new Set([
      ...String(typeof a === "string" ? a : "object").split(" | "),
      ...String(typeof b === "string" ? b : "object").split(" | "),
    ]);
    return [...types].sort().join(" | ");
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  const out: Record<string, Shape> = {};
  for (const key of keys) {
    // A key missing on some elements is optional ("?").
    if (!(key in a) || !(key in b)) out[key.endsWith("?") ? key : `${key}?`] = (a[key] ?? b[key])!;
    else out[key] = merge(a[key], b[key]);
  }
  return out;
}

function collectEnums(value: unknown, fields: Set<string>, found: Map<string, Set<string>>) {
  if (Array.isArray(value)) return value.forEach((v) => collectEnums(v, fields, found));
  if (value === null || typeof value !== "object") return;
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    if (fields.has(key) && typeof v === "string" && v.length <= MAX_ENUM_LENGTH) {
      found.set(key, (found.get(key) ?? new Set()).add(v));
    }
    collectEnums(v, fields, found);
  }
}

async function main() {
  const [module, path, ...rest] = process.argv.slice(2);
  if (!module || !path || !isAuvpModule(module))
    throw new Error("Uso: npx tsx scripts/auvp-shape.ts <module> <path> [--enum a,b]");
  const enumFlag = rest.indexOf("--enum");
  const enumFields = new Set(
    enumFlag >= 0 ? (rest[enumFlag + 1] ?? "").split(",").filter(Boolean) : [],
  );

  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const client = createAuvpClient({
      store: dbCredentialStore(drizzle(sql, { casing: "snake_case" })),
      key: parseSecretKey(process.env.AUVP_SECRET_KEY),
    });
    const status = (await client.status()).find((s) => s.module === module);
    if (status)
      console.log(
        `session expiresAt: ${status.expiresAt?.toISOString() ?? "unknown"} (saved ${status.updatedAt?.toISOString()})`,
      );

    const [pathname, search] = path.split("?");
    const response = await client.request({
      module,
      path: pathname!,
      query: new URLSearchParams(search ?? ""),
    });
    console.log(`GET ${pathname} → ${response.status} ${response.contentType}`);
    console.log(JSON.stringify(describe(response.data), null, 2));

    if (enumFields.size) {
      const found = new Map<string, Set<string>>();
      collectEnums(response.data, enumFields, found);
      for (const [key, values] of found) console.log(`${key}: ${[...values].sort().join(", ")}`);
    }
  } finally {
    await sql.end();
  }
}

main().catch((error: unknown) => {
  // AuvpError messages carry no secrets; the upstream body is left out on purpose.
  console.error(error instanceof Error ? `${error.name}: ${error.message}` : error);
  process.exitCode = 1;
});
