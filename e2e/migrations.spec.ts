import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import journal from "../drizzle/meta/_journal.json";
import { connectE2eDb } from "./db";
import { E2E_DATABASE_URL } from "./env";

// drizzle/ starts with a baseline migration holding the whole schema at that point. Its `when`
// equals the last migration of the repo this template came from (0007_min_purchase), so a database
// already at 0007 skips it and a new one applies it. Both apply the migrations that came later. Each test runs on its own scratch database.

const BASELINE_WHEN = 1793737431411;
const SCRATCH_DB = "carteira_baseline_test";

function scratchUrl() {
  const url = new URL(E2E_DATABASE_URL);
  url.pathname = `/${SCRATCH_DB}`;
  return url.toString();
}

async function recreateScratchDb() {
  const admin = postgres(E2E_DATABASE_URL, { max: 1, onnotice: () => {} });
  try {
    await admin.unsafe(`drop database if exists "${SCRATCH_DB}" with (force)`);
    await admin.unsafe(`create database "${SCRATCH_DB}"`);
  } finally {
    await admin.end();
  }
}

async function publicTables(client: postgres.Sql) {
  const rows = await client<{ name: string }[]>`
    select table_name as name from information_schema.tables where table_schema = 'public' order by 1`;
  return rows.map((r) => r.name);
}

test.beforeEach(recreateScratchDb);

test("the journal starts with the baseline, dated like 0007_min_purchase, and later ones are newer", () => {
  expect(journal.entries[0]).toMatchObject({ tag: "0000_baseline", when: BASELINE_WHEN });
  // Drizzle skips a migration dated before the last applied one.
  const dates = journal.entries.map((e) => e.when);
  expect(dates).toEqual([...new Set(dates)].sort((a, b) => a - b));
});

test("on an empty database, migrate creates the whole schema", async () => {
  const { client, db } = connectE2eDb(scratchUrl());
  try {
    await migrate(db, { migrationsFolder: "drizzle" });
    expect(await publicTables(client)).toEqual([
      "answers",
      "assets",
      "auvp_credentials",
      "classes",
      "questions",
      "quotes",
      "tag_limits",
    ]);
    const [applied] = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    expect(applied.n).toBe(journal.entries.length);
  } finally {
    await client.end();
  }
});

test("on a database already at 0007, migrate skips the baseline and applies the rest", async () => {
  const { client, db } = connectE2eDb(scratchUrl());
  try {
    // What drizzle leaves after applying 0000–0007: the baseline's schema, and its own table with
    // the last row dated like 0007. Running the baseline again would fail ("already exists").
    await client.unsafe(readFileSync("drizzle/0000_baseline.sql", "utf8"));
    await client.unsafe(`create schema drizzle`);
    await client.unsafe(
      `create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`,
    );
    await client`insert into drizzle.__drizzle_migrations (hash, created_at) values ('0006', 1793728203883), ('0007', ${BASELINE_WHEN})`;

    await migrate(db, { migrationsFolder: "drizzle" });

    const [applied] = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    expect(applied.n).toBe(2 + journal.entries.length - 1);
  } finally {
    await client.end();
  }
});
