import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "../src/db/schema";
import { E2E_DATABASE_URL } from "./env";

export function connectE2eDb(url = E2E_DATABASE_URL) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  return { client, db: drizzle(client, { schema, casing: "snake_case" }) };
}
