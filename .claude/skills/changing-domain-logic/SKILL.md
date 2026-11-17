---
name: changing-domain-logic
description: >
  Change or test the pure portfolio rules in src/domain/ (score, allocation, contribution) of
  carteira-auvp: keep them pure, follow the spec in issue #1, build fixtures with test-helpers,
  and test invariants (ideal %, deviation never worsens, convergence) on the seed and on seeded
  random portfolios. Use when touching src/domain/**, evaluatePortfolio, calculateContribution,
  evaluateScore, or writing tests about allocation math.
---

# Changing domain logic

## The pipeline

`loadPortfolio()` (server, I/O) → `evaluatePortfolio(input)` → `calculateContribution(evaluation, amount)`.

- `score.ts` — `evaluateScore(answers, questionCount, importedScore)`: yes − no when complete, else the imported score ("não verificada"), else incomplete.
- `allocation.ts` — value in BRL (USD × `usdBrl`; Manual = `manualValue`), weight (`max(0, score)` in questionnaire classes, `manualWeight` in manual ones, 0 if `!acceptsContribution`), `idealPctOfClass = weight / Σ eligible weights`, `idealPctOfPortfolio = target × idealPctOfClass`, `deviation = currentPct − ideal`.
- `contribution.ts` — blocks on errors (amount ≤ 0, targets ≠ 100%, missing class/quote, incomplete questionnaire); per-asset deficits against `total + amount`; proportional split; B3 whole shares, US/Crypto 6 decimals, Manual in cents; leftover spent on the largest remaining deficit that fits.

The algorithm is specified in issue #1 — read it before changing behavior, and cite it in comments.

## Rules

- No React, DB, `fetch`, env, or current time inside `src/domain/`. Pass everything in.
- Percentages and deviations are 0–1 fractions (0.02 = 2 pp). Format only at the edge (`src/lib/format.ts`).
- pt-BR text that reaches the UI (error/warning messages) is built here on purpose, so the screens stay dumb.

## Testing

- Build inputs with `src/domain/test-helpers.ts`: `makeClass`, `makeAsset`, `makeQuote`, `makeInput`. Override only what the case needs.
- **Real data:** `src/domain/convergence.test.ts` prices the seed (`SEED_CLASSES`, `seedAssets()`, `VNQ_ANSWERS` from `src/db/seed.ts`) with `FAKE_PRICES` (`src/server/quotes/fake-prices.ts`) — the same numbers the e2e suite sees. Apply suggested purchases with `applyPurchase` (`src/features/contribution/register-calc.ts`) to simulate successive contributions.
- **Property-style tests without a dependency:** a seeded PRNG (mulberry32) generates hundreds of portfolios; failures are reproducible by seed. `package.json` is a contract file, so do not add `fast-check` without an issue.
- Generator pitfalls already hit:
  - put target rounding on the **largest** class (a 0-target class can go negative);
  - make sure every class with a target has an eligible asset, or the "never worsens" invariant legitimately fails;
  - `arr.every((t) => t === 0)` narrows `number[]` to `0[]` in TS ≥ 5.5 — use a sum check.
- Rounding: B3 buys whole shares, so assert bounds with **one share of slack**, and convergence as "strictly decreasing until < 1 pp, then stays below", not "always decreasing".
- `it.each` rows need an explicit tuple type (`[string, PortfolioInput][]`) or tsc rejects the callback.
- A rule the spec wants but the code does not satisfy, in a file you may not change: `it.fails(...)` with a comment explaining the gap, and raise it in the PR. Known one: deficits are per asset and never capped by the class deficit.

Run `npx vitest run src/domain` while iterating; full `npm test` before handing off.
