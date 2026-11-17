---
name: changing-the-schema
description: >
  Add or change database columns/tables in carteira-auvp with Drizzle: edit src/db/schema.ts,
  generate the migration, write safe backfills, update seed, test helpers, queries and e2e, and
  renumber the migration when main added one first. Use for any change to src/db/schema.ts,
  drizzle/**, src/db/seed.ts, or when a PR conflicts on drizzle/meta/_journal.json.
---

# Changing the schema

`src/db/schema.ts` is a contract file: change it only when the issue authorizes it (or through #2).

## Rules

- **Additive only.** New nullable columns or new tables. Never drop or rename a column with data in a feature PR; never delete a migration that reached `main`.
- **Types are inferred.** `src/domain/types.ts` derives `Asset`, `AssetClass`, … from the schema, so a new column appears everywhere automatically — and every object literal that builds those types (test helpers, explicit `select({...})` lists) must gain it.
- **Backfills only fill `NULL`s** and match by a stable natural key (class `name`, asset `ticker`). Production data is the user's real portfolio; `npm run db:seed` wipes everything and is for dev/test only.

## Steps

1. Edit `src/db/schema.ts`. Add a doc comment per column (what it holds, `null` meaning). Update the header comment if the issue authorized the contract change.
2. Generate: `npx drizzle-kit generate --name <what_changed>`. It writes `drizzle/NNNN_<name>.sql` and `drizzle/meta/NNNN_snapshot.json`. Never hand-edit the snapshot or journal.
3. Optional backfill: append to the generated `.sql`, each statement separated by `--> statement-breakpoint`:
   ```sql
   UPDATE "classes" SET "color" = v.color FROM (VALUES ('Renda Fixa', '#E86F1C')) AS v(name, color)
   WHERE "classes"."name" = v.name AND "classes"."color" IS NULL;
   ```
4. Seed (`src/db/seed.ts`): add the values. Prefer a `Record<ticker, value>` map next to `DESCRIPTIONS` over widening the `AssetRow` tuple. Keep backfill and seed values identical.
5. Follow the column through:
   - `src/domain/test-helpers.ts` (`makeClass` / `makeAsset` defaults),
   - explicit column lists (e.g. `src/features/classes/queries.ts` `select({...})`),
   - zod form schemas + their tests, form defaults, server actions,
   - UI and e2e.
6. `npm run typecheck` finds every missed object literal.

## Local databases

- Dev: `npm run db:migrate`.
- e2e: `e2e/global-setup.ts` migrates `carteira_test`. If you regenerated or renumbered a migration that this DB already applied, drop it first or Drizzle skips/duplicates statements:
  ```bash
  docker compose exec -T db psql -U carteira -d postgres -c "drop database if exists carteira_test"
  ```

## When main added a migration first (conflict on `_journal.json` / `NNNN_snapshot.json`)

Two branches both generated `0001_*`. Keep main's, regenerate yours on top:

1. Save your migration's extra SQL (backfills) somewhere outside the repo.
2. `git checkout origin/main -- drizzle/meta/_journal.json drizzle/meta/<NNNN>_snapshot.json`
3. Delete your `drizzle/NNNN_<yours>.sql` (and your snapshot if it differs from main's).
4. `npx drizzle-kit generate --name <yours>` → becomes the next number. Paste the saved backfill back in.
5. Drop the e2e DB (above), then run typecheck, unit and e2e.

Production (`vercel-build`) runs `drizzle-kit migrate` on deploy, so the merged order is what production gets.
