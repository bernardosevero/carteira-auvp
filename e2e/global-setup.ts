import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { seed } from "../src/db/seed";
import { connectE2eDb } from "./db";
import { E2E_DATABASE_URL } from "./env";

/** Creates the test database if needed, applies migrations and seeds it. */
export default async function globalSetup() {
  const url = new URL(E2E_DATABASE_URL);
  const dbName = url.pathname.slice(1);
  const admin = postgres({
    ...connectionOptions(url),
    database: "postgres",
    max: 1,
    onnotice: () => {},
  });
  try {
    const [exists] = await admin`select 1 from pg_database where datname = ${dbName}`;
    if (!exists) await admin.unsafe(`create database "${dbName}"`);
  } finally {
    await admin.end();
  }

  const { client, db } = connectE2eDb();
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    await seed(db);
  } finally {
    await client.end();
  }
}

function connectionOptions(url: URL) {
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
  };
}
