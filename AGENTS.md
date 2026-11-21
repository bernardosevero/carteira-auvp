<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Carteira — Development Guide

Personal app that replaces the "Carteira — Notas & Aportes" spreadsheet: allocation by strategic class, questionnaire scores and buy-only contribution suggestions. Next.js 16 · TypeScript strict · Tailwind 4 + shadcn/ui · Postgres (Neon) + Drizzle · Auth.js (GitHub) · Vitest · Playwright · npm.

## Codebase Structure

- Entry points: `src/app/(app)/` (signed-in pages, pt-BR route folders), `src/proxy.ts` (route protection; Next 16's `middleware.ts`), `src/db/schema.ts` (tables), `src/server/portfolio.ts` (`loadPortfolio()`, the one read path for the portfolio).
- [README](README.md) — read first in a new session: setup, env vars, commands, and the **architecture diagram** (Mermaid) with how a request flows.
- Issue #1 (spec) — read before changing allocation, score or contribution rules; it defines the algorithm step by step.
- [docs/DEPLOY.md](docs/DEPLOY.md) — read before touching Vercel, Neon, OAuth callbacks or `vercel-build`.
- [docs/auvp.md](docs/auvp.md) — read before calling AUVP from the server or changing `src/server/auvp/` (sessions, modules, error codes).
- Layers: `src/domain/` (pure rules) ← `src/features/<area>/` (queries, server actions, components) ← `src/app/` (thin pages). `src/server/` holds server-only I/O (quotes, AUVP, auth, portfolio loader). `src/lib/` holds pure helpers shared by screens.

## Commands

- `npm run dev` — dev server on :3000 (needs Postgres: `docker compose up -d --wait`, then `npm run db:migrate && npm run db:seed`).
- `npm run lint` · `npm run typecheck` · `npm test` — run all three before calling work done; CI runs the same.
- `npm run e2e` — Playwright on a separate `carteira_test` DB, mobile viewport, fake quotes. Needs the docker Postgres. Takes ~2 min: run it in the background.
- `npm run db:generate` — new migration from `src/db/schema.ts`. Never hand-write the snapshot.
- A missing Docker daemon or browser binary means setup has not run, not that the task cannot be checked — start it (`docker compose up -d --wait`, `npx playwright install chromium`) and continue.
- Visual work is not confirmed by reading code. Render it (e2e screenshot in both themes, phone viewport) and look before calling it done.

## Issues and scope

- Every change starts from a GitHub issue. Each issue lists the **paths it may create/edit**; stay inside them. `[review]`
- **Contract files change only through issue #2** (or an issue that explicitly authorizes it): `src/db/schema.ts`, `src/domain/types.ts`, `src/components/ui/**`, `src/app/(app)/layout.tsx`, `src/components/app-nav.tsx`, `package.json`, `e2e/fixtures.ts`. If something is missing, comment on #2 instead. `[review]`
- A change needed outside the allowed paths (e.g. a test helper that must gain a field) is allowed only when the build breaks without it — call it out in the PR body. `[review]`
- Follow `/working-on-issues` for the end-to-end loop (read issue → branch → implement → verify → PR).

## Commits and Pull Requests

- [Conventional commits](https://www.conventionalcommits.org/) for commits and PR titles: `<type>(<scope>): <description>`, lowercase, no trailing period, first line < 72 chars. Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`. Scopes in use: `domain`, `server`, `quotes`, `auvp`, `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `auth`, `seed`. Append `(#N)` when the commit closes an issue.
- Branches: `feat/…`, `fix/…`, `docs/…`, `chore/…`. Never commit to `main`.
- PR bodies follow `/opening-prs`: what changed per item, deviations from the issue, how it was tested (exact counts), and anything the reviewer must decide. Never paste secrets, AUVP sessions or personal financial data.
- Once a branch has an open PR, keep it current: push fixes, and when `main` moves and the PR conflicts, merge `main` in and resolve (migrations renumber — see `/changing-the-schema`).
- Merging is the owner's call. Do not merge a PR without an explicit instruction in the current conversation.

## Architecture guidelines

Each rule is tagged with what catches a violation: `[lint: <tool>]` means CI blocks it and the text is only the reason; `[review]` means only a reader catches it.

- **`src/domain/` is pure** — no React, database, `fetch`, `Date.now()` or env. Inputs in, values out, so every rule is unit-testable with `src/domain/test-helpers.ts`. `[review]` See `/changing-domain-logic`.
- **Pages are thin.** A page reads params, calls a feature query, renders a feature component. Logic lives in `src/features/<area>/` or `src/domain/`. `[review]`
- **Writes go through server actions** in `src/features/<area>/actions.ts`: `requireUser()` first, validate with the area's zod schema (the client sends the raw form input and the action re-parses it), then `revalidatePath("/", "layout")`. Return `ActionResult`, never throw for user errors. `[review]` See `/building-screens`.
- **The portfolio is read only through `loadPortfolio()`** and evaluated with `evaluatePortfolio()`; contribution math only in `calculateContribution()`. Screens never recompute percentages themselves. `[review]`
- **External calls live in `src/server/`** (`quotes/`, `auvp/`) with timeouts and typed errors; e2e runs with `QUOTES_PROVIDER=fake` and must never hit the network. `[review]`
- **AUVP is read-only.** Only `GET` (plus Analítica's `POST /api/bff`); sessions are encrypted in `auvp_credentials` and never logged or committed. `[review]`
- **Schema changes are additive** (new nullable columns, new tables); a backfill only fills `NULL`s. Seed, test helpers and e2e follow in the same PR. `[review]` See `/changing-the-schema`.
- **The README Mermaid diagram stays true.** A PR that adds or removes a layer, route group, table, external service or script updates the diagram in the same PR. `[review]`
- TypeScript `strict`; no `any` in new code. `[lint: tsc]` React hooks rules and Next core-web-vitals. `[lint: eslint]`

## Code Style

- **Internal code is English** (identifiers, files, DB tables/columns/enum values, comments, tests). **pt-BR only for what the user sees**: UI text, route URLs (`/aporte`, `/ativos`, `/classes`, `/questionario`) and user data (class names, question texts). `[review]`
- Mobile-first: design for the phone viewport, then `md:`. Colors come from theme tokens (`bg-background`, `text-muted-foreground`…) so both themes work; user-defined colors (class colors) are inline styles. `[review]`
- Numbers typed by the user go through `parseDecimal` (pt-BR comma); display through `src/lib/format.ts` (`formatBRL`, `formatPct`, `formatPp`, `formatQuantity`). `[review]`
- Match the surrounding code: comment density, naming and idiom. Doc comments explain _why_; issue numbers (`#18`) mark where a rule came from. `[review]`
- e2e locators use roles and accessible names (`getByRole("listitem", { name: ticker })`); keep accessible names unique per row. `[review]` See `/writing-e2e-tests`.

### Naming map (issue text → code)

The issues are written in Portuguese. Translate with this map.

| Issue                                                                                                                                                     | Code                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| classe / meta / modo / ordem / cor                                                                                                                        | `AssetClass` (table `classes`) / `target` / `mode` / `sortOrder` / `color`                                                                                                                          |
| modo `questionario` \| `manual`                                                                                                                           | `"questionnaire"` \| `"manual"`                                                                                                                                                                     |
| questionário `acoes` \| `fiis`                                                                                                                            | `"stocks"` \| `"real_estate"`                                                                                                                                                                       |
| ativo: descricao, tipo, classeId, fonte, idCotacao, moeda, quantidade, precoMedio, valorManual, pesoManual, aceitaAporte, notaImportada, setor, exposição | `Asset`: `description`, `type`, `classId`, `source`, `quoteId`, `currency`, `quantity`, `averagePrice`, `manualValue`, `manualWeight`, `acceptsContribution`, `importedScore`, `sector`, `exposure` |
| fonte `B3` \| `EUA` \| `Cripto` \| `Manual`                                                                                                               | `"B3"` \| `"US"` \| `"Crypto"` \| `"Manual"`                                                                                                                                                        |
| pergunta: critério, texto                                                                                                                                 | `Question`: `criterion`, `text`                                                                                                                                                                     |
| resposta `sim` \| `nao`                                                                                                                                   | `Answer.answer`: `"yes"` \| `"no"`                                                                                                                                                                  |
| cotação: preco, moeda, fonte, atualizadoEm, status                                                                                                        | `Quote`: `price`, `currency`, `provider`, `updatedAt`, status `"ok"` \| `"error"`                                                                                                                   |
| nota / origem `respostas` \| `importada` \| `incompleta` / faltando                                                                                       | `score` / `"answers"` \| `"imported"` \| `"incomplete"` / `missing`                                                                                                                                 |
| `src/domain/nota.ts` · `avaliarNota`                                                                                                                      | `src/domain/score.ts` · `evaluateScore(answers, questionCount, importedScore)`                                                                                                                      |
| `src/domain/alocacao.ts` · `avaliarCarteira`                                                                                                              | `src/domain/allocation.ts` · `evaluatePortfolio(input: PortfolioInput): PortfolioEvaluation`                                                                                                        |
| `src/domain/aporte.ts` · `calcularAporte`                                                                                                                 | `src/domain/contribution.ts` · `calculateContribution(evaluation, amount): ContributionResult`                                                                                                      |
| `respostasPorAtivo`, `totalPerguntasPorQuestionario`, `usdbrl`, `atualizadoEm`                                                                            | `answersByAsset`, `questionCountByQuestionnaire`, `usdBrl`, `quotesUpdatedAt`                                                                                                                       |
| `AtivoAvaliado` / `ClasseAvaliada` / patrimônio                                                                                                           | `EvaluatedAsset` / `EvaluatedClass` / `totalValue`                                                                                                                                                  |
| `ResultadoAporte` {erros, avisos, compras, investido, sobra}                                                                                              | `ContributionResult` {`errors`, `warnings`, `purchases`, `invested`, `leftover`}                                                                                                                    |
| % ideal na classe / na carteira, % atual, desvio, peso, elegível                                                                                          | `idealPctOfClass` / `idealPctOfPortfolio`, `currentPct`, `deviation`, `weight`, `eligible`                                                                                                          |
| `loadPortfolio`, `getQuotes`, `refreshQuotes`                                                                                                             | same names (`src/server/portfolio.ts`, `src/server/quotes/`)                                                                                                                                        |
| `src/features/classes` · `ativos` · `questionario` · `alocacao` · `aporte`                                                                                | `src/features/classes` · `assets` · `questionnaire` · `allocation` · `contribution`                                                                                                                 |
| `src/features/aporte/registrar*` · `aplicarCompra`                                                                                                        | `src/features/contribution/register*` · `applyPurchase(asset, quantity, price)`                                                                                                                     |

Route folders under `src/app/(app)/` keep the pt-BR URL names (`aporte/`, `ativos/`, `classes/`, `questionario/`).

## Skills

Task playbooks live in `.claude/skills/<name>/SKILL.md` and load on demand. Use them instead of re-deriving the process:

- `/working-on-issues` — the full loop from issue to PR, including scope checks.
- `/changing-the-schema` — columns, migrations, backfills, seed, renumbering after a merge.
- `/changing-domain-logic` — pure rules in `src/domain/` and how to test them (fixtures, invariants).
- `/building-screens` — a page + feature (query, server action, zod schema, mobile-first UI, both themes).
- `/writing-e2e-tests` — Playwright fixtures, seed, fake quotes, locators, running locally.
- `/opening-prs` — commit, PR body shape, keeping the PR mergeable.
- `/editing-agents-md` — before changing this file or adding a skill.
