---
name: changing-domain-logic
description: >
  Change or test the pure portfolio rules in src/domain/ (score, allocation, contribution) of
  carteira-auvp: keep them pure, follow the documented algorithm, build fixtures with test-helpers,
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

The algorithm is summarized in the README ("How the contribution is calculated") and specified step by step in the doc comments of `contribution.ts` ("steps 1–6"). Read both before changing behavior; a behavior change updates both and comes from an issue that describes it.

## Rules

- No React, DB, `fetch`, env, or current time inside `src/domain/`. Pass everything in. ESLint enforces it (`eslint.config.mjs`); tests (`*.test.ts`) may import the seed and fakes.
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

Run `npx vitest run src/domain` while iterating; `npm run test:coverage` before handing off. It fails when `src/domain` drops below 95% of lines or branches: cover the new branches instead of lowering the gate. Open `coverage/index.html` to see which branches are missing.

## Definition of done

- [ ] `src/domain` stays pure (lint green) and every input comes in as a parameter.
- [ ] Each new rule or branch has a unit test, including the edge cases (zero, empty, rounding).
- [ ] Invariants still hold on the seed and on the seeded random portfolios (`convergence.test.ts`).
- [ ] `npm run test:coverage` is green (≥ 95% lines and branches in `src/domain`).
- [ ] A behavior change updates the README summary and the doc comments in the same PR.
