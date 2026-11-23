import { expect, test } from "@playwright/test";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import journal from "../drizzle/meta/_journal.json";
import { connectE2eDb } from "./db";
import { E2E_DATABASE_URL } from "./env";

// drizzle/ holds a single baseline migration with the full schema. Its `when` equals the last
// migration of the repo this template came from (0007_min_purchase), so a database already at
// 0007 skips it and a new one applies it. Each test runs on its own scratch database.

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

test("the journal has only the baseline, dated like 0007_min_purchase", () => {
  expect(journal.entries.map((e) => [e.tag, e.when])).toEqual([["0000_baseline", BASELINE_WHEN]]);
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
    expect(applied.n).toBe(1);
  } finally {
    await client.end();
  }
});

test("on a database already at 0007, migrate does nothing", async () => {
  const { client, db } = connectE2eDb(scratchUrl());
  try {
    // What drizzle leaves after applying 0000–0007: its table, last row dated like 0007.
    await client.unsafe(`create schema drizzle`);
    await client.unsafe(
      `create table drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`,
    );
    await client`insert into drizzle.__drizzle_migrations (hash, created_at) values ('0006', 1793728203883), ('0007', ${BASELINE_WHEN})`;

    await migrate(db, { migrationsFolder: "drizzle" });

    expect(await publicTables(client)).toEqual([]);
    const [applied] = await client`select count(*)::int as n from drizzle.__drizzle_migrations`;
    expect(applied.n).toBe(2);
  } finally {
    await client.end();
  }
});
