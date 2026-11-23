<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# carteira-auvp — Development Guide

A self-hosted app that balances an investment portfolio by **strategic class**: questionnaire scores and buy-only contribution suggestions, for Brazilian clients of AUVP (not affiliated with it). Each person runs their own fork and instance. Next.js 16 · TypeScript strict · Tailwind 4 + shadcn/ui · Postgres (Neon) + Drizzle · Auth.js (GitHub) · Vitest · Playwright · npm.

## Codebase Structure

- Entry points: `src/app/(app)/` (signed-in pages, pt-BR route folders), `src/proxy.ts` (route protection; Next 16's `middleware.ts`), `src/db/schema.ts` (tables), `src/server/portfolio.ts` (`loadPortfolio()`, the one read path for the portfolio).
- [README](README.md) — read first in a new session: setup, env vars, commands, the contribution algorithm in short, and the **architecture diagram** (Mermaid) with how a request flows.
- [CONTRIBUTING.md](CONTRIBUTING.md) — the human version of this file: PR title, required checks, upstream vs fork.
- [docs/DEPLOY.md](docs/DEPLOY.md) — read before touching Vercel, Neon, OAuth callbacks or `vercel-build`.
- [docs/auvp.md](docs/auvp.md) — read before calling AUVP from the server or changing `src/server/auvp/` (sessions, modules, error codes). [docs/auvp-import.md](docs/auvp-import.md) — before changing the suggested answers (`src/domain/auvp-answers.ts`).
- Layers: `src/domain/` (pure rules) ← `src/features/<area>/` (queries, server actions, components) ← `src/app/` (thin pages). `src/server/` holds server-only I/O (quotes, AUVP, auth, portfolio loader). `src/lib/` holds pure helpers shared by screens.

## Commands

- `npm run dev` — dev server on :3000 (needs Postgres: `docker compose up -d --wait`, then `npm run db:migrate && npm run db:seed`).
- `npm run format:check` · `npm run lint` · `npm run typecheck` · `npm run test:coverage` · `npm run e2e:covers` — run all five before calling work done; CI runs the same. `npm run format` fixes formatting.
- `npm run e2e` — Playwright on a separate `carteira_test` DB, mobile viewport, fake quotes. Needs the Docker Postgres. Takes ~2 min: run it in the background.
- `npm run db:generate` — new migration from `src/db/schema.ts`. Never hand-write the snapshot.
- A missing Docker daemon or browser binary means setup has not run, not that the task cannot be checked — start it (`docker compose up -d --wait`, `npx playwright install chromium`) and continue.
- Visual work is not confirmed by reading code. Render it (e2e screenshot in both themes, phone viewport) and look before calling it done.

## Issues and scope

- Every change starts from a GitHub issue. Each issue lists the **paths it may create/edit**; stay inside them. `[review]`
- **Contract files change only when an issue lists them explicitly**: `src/db/schema.ts`, `src/domain/types.ts`, `src/components/ui/**`, `src/app/(app)/layout.tsx`, `src/components/app-nav.tsx`, `package.json`, `e2e/fixtures.ts`. If one is missing, comment on the issue instead of changing it. `[review]`
- A change needed outside the allowed paths (e.g. a test helper that must gain a field) is allowed only when the build breaks without it — call it out in the PR body. `[review]`
- Follow `/working-on-issues` for the end-to-end loop (read issue → branch → implement → verify → PR).

## Language

- **English** for code (identifiers, files, DB tables/columns/enum values, comments, tests), docs, issues, PRs and commits. `[review]`
- **Brazilian Portuguese only for what the user sees**: UI text, route URLs (`/aporte`, `/ativos`, `/classes`, `/questionario`, `/sobre`) and user data (class names, question texts). There is no i18n. `[review]`
- `README`, `CONTRIBUTING` and `docs/DEPLOY` also have a `.pt-BR.md` twin: a change to one updates the other in the same PR. `[review]`
- Domain terms keep the method's pt-BR names when they are user data or AUVP's own labels (criteria `ROE`, `DIVIDENDOS`, `P/VP`…); everything else is English (`AssetClass`, `target`, `score`, `contribution`). `[review]`

## AUVP data and secrets

- **AUVP is read-only.** Only `GET` (plus Analítica's `POST /api/bff`). The client refuses other methods; keep it that way. `[review]`
- **AUVP's non-public content never enters the repo**: the guiding question texts, users' answers and positions. They live only in each instance's database. Seed and e2e use made-up questions with the real criterion keys; fixtures are anonymized. `[review]`
- Sessions are encrypted in `auvp_credentials` and are never logged, printed, committed or pasted in issues/PRs. Use `scripts/auvp-shape.ts` to share a response's shape. See [SECURITY.md](SECURITY.md). `[review]`
- No real portfolio values, e-mails, `.env` values or database URLs in code, docs, screenshots or PR bodies. `[review]`

## Commits and Pull Requests

- PRs are **squash-merged**: the **PR title** becomes the commit on `main` and must be a [conventional commit](https://www.conventionalcommits.org/): `<type>(<scope>): <description>`, lowercase, no trailing period, < 72 chars. Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`. Scopes: `domain`, `server`, `quotes`, `auvp`, `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `auth`, `seed`, `ci`. `[lint: .github/workflows/pr-title.yml]`
- Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…`, `test/…`. Never commit to `main`.
- PR bodies follow `.github/pull_request_template.md` (see `/opening-prs`): what changed per item, deviations from the issue, how it was tested (exact counts), screenshots in both themes for visual changes. A change that matters to people running an instance adds a changeset (`npx changeset`).
- Once a branch has an open PR, keep it current: push fixes, and when `main` moves and the PR conflicts, merge `main` in and resolve (migrations renumber — see `/changing-the-schema`).
- Merging is the maintainer's call. Do not merge a PR without an explicit instruction in the current conversation.

## Architecture

Each rule is tagged with what catches a violation: `[lint: <tool>]` means CI blocks it and the text is only the reason; `[review]` means only a reader catches it.

- **`src/domain/` is pure** — no React, Next, database, `fetch`, `Date.now()`/`new Date()` or `process.env`, so every rule is unit-testable with `src/domain/test-helpers.ts`. Coverage stays ≥ 95% (lines and branches). `[lint: eslint, vitest coverage]` See `/changing-domain-logic`.
- **Pages are thin.** A page reads params, calls a feature query, renders a feature component; it never imports `@/db` or `drizzle-orm`. `[lint: eslint]` Logic lives in `src/features/<area>/` or `src/domain/`. `[review]`
- **Every page has an e2e spec** that declares `// covers: /route`. `[lint: npm run e2e:covers]`
- **Writes go through server actions** in `src/features/<area>/actions.ts`: `requireUser()` first, validate with the area's zod schema (the client sends the raw form input and the action re-parses it), then `revalidatePath("/", "layout")`. Return `ActionResult`, never throw for user errors. `[review]` See `/building-screens`.
- **No floating promises**, no async callbacks where a void one is expected, exhaustive `switch` on unions. `[lint: eslint]`
- **The portfolio is read only through `loadPortfolio()`** and evaluated with `evaluatePortfolio()`; contribution math only in `calculateContribution()`. Screens never recompute percentages themselves. `[review]`
- **External calls live in `src/server/`** (`quotes/`, `auvp/`) with timeouts and typed errors; e2e runs with `QUOTES_PROVIDER=fake` and `E2E=true` and must never hit the network. `[review]`
- **Schema changes are additive** (new nullable columns, new tables); a backfill only fills `NULL`s. Seed, test helpers and e2e follow in the same PR. Forks keep their data when they sync, so a migration must be safe on any instance. `[review]` See `/changing-the-schema`.
- **The README Mermaid diagram stays true** (in both READMEs). A PR that adds or removes a layer, route, table, external service or script updates it in the same PR. `[review]`
- TypeScript `strict`; no `any` in new code. `[lint: tsc]` Formatting is Prettier's. `[lint: prettier]`

## Code Style

- Mobile-first: design for the phone viewport, then `md:`. Colors come from theme tokens (`bg-background`, `text-muted-foreground`…) so both themes work; user-defined colors (class colors) are inline styles. `[review]`
- Numbers typed by the user go through `parseDecimal` (pt-BR comma); display through `src/lib/format.ts` (`formatBRL`, `formatPct`, `formatPp`, `formatQuantity`). `[review]`
- Match the surrounding code: comment density, naming and idiom. Doc comments explain _why_. `[review]`
- e2e locators use roles and accessible names (`getByRole("listitem", { name: ticker })`); keep accessible names unique per row. `[review]` See `/writing-e2e-tests`.

Route folders under `src/app/(app)/` keep the pt-BR URL names (`aporte/`, `ativos/`, `classes/`, `questionario/`, `sobre/`).

## Skills

Task playbooks in `.claude/skills/<name>/SKILL.md`, loaded on demand. Each ends with a definition of done. Use them instead of re-deriving the process:

| Skill                                                                     | Read it when                                                                                    |
| ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| [`/working-on-issues`](.claude/skills/working-on-issues/SKILL.md)         | starting any issue: the loop from issue to PR, with scope checks                                |
| [`/changing-the-schema`](.claude/skills/changing-the-schema/SKILL.md)     | touching `src/db/schema.ts`, `drizzle/**`, the seed, or a PR conflicts on the migration journal |
| [`/changing-domain-logic`](.claude/skills/changing-domain-logic/SKILL.md) | touching `src/domain/**` (score, allocation, contribution) or its tests                         |
| [`/building-screens`](.claude/skills/building-screens/SKILL.md)           | adding or changing a page, form, dialog or list                                                 |
| [`/writing-e2e-tests`](.claude/skills/writing-e2e-tests/SKILL.md)         | touching `e2e/**`, an e2e test fails, or a UI change needs coverage                             |
| [`/opening-prs`](.claude/skills/opening-prs/SKILL.md)                     | committing, opening or updating a PR, or resolving conflicts with `main`                        |
| [`/contributing-upstream`](.claude/skills/contributing-upstream/SKILL.md) | deciding whether a change goes upstream or stays in a fork, or syncing a fork                   |
| [`/editing-agents-md`](.claude/skills/editing-agents-md/SKILL.md)         | changing this file, adding a skill, or a convention keeps getting broken                        |
