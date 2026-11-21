---
name: writing-e2e-tests
description: >
  Write, fix and run Playwright e2e tests in carteira-auvp: the fixtures (signed-in page,
  freshly seeded db), fake quotes, mobile viewport, role-based locators, asserting stored values,
  theme checks, screenshots, and running locally with the docker Postgres. Use when touching e2e/**,
  when an e2e test fails, or when a UI change needs coverage.
---

# Writing e2e tests

## What you get

- `import { expect, test } from "./fixtures";` (contract file — change it only when the issue lists it).
- `page` is already signed in through the test login (`E2E=true`, `e2e@carteira.test`).
- `db` is the `carteira_test` database, **re-seeded before every test**: prepare data with Drizzle (`db.update(assets).set(...)`) and assert what was stored (`db.query.assets.findFirst(...)`).
- Quotes come from `QUOTES_PROVIDER=fake` (`src/server/quotes/fake-prices.ts`, USD/BRL 5,3716): numbers are deterministic, no network.
- Serial run, 1 worker, Pixel 7 viewport (`playwright.config.ts`). Locally the server is `next dev` on :3100; CI uses `build` + `start`.

## Writing a spec

- One file per screen/flow (`e2e/<area>.spec.ts`); test names in English, sentences describing behavior.
- First line: `// covers: /route, /other-route` with every page the spec exercises (dynamic segments as in the folder: `/ativos/[id]`). `npm run e2e:covers` fails when a page has no spec, or a spec names a page that is gone.
- Locate by role and accessible name: `page.getByRole("listitem", { name: "Ações Nacionais" })`, `getByLabel("Valor do aporte (R$)")`, `getByRole("button", { name: "Salvar" })`. Use `{ exact: true }` when one name is a prefix of another ("Renda Fixa" vs "Renda Fixa Internacional").
- Names match by **substring**: an icon link labelled "Abrir ITSA4…" makes `getByRole("link", { name: "ITSA4" })` ambiguous. Keep row names unique; scope inside the row (`row.getByRole(...)`) or use a `data-testid` for secondary elements.
- Class cards are `<details>`: click `locator("summary")` before asserting their assets.
- `data-testid` only for values without a natural role (`total-value`, `asset-quantity`, `class-bar`); assert absence with `toHaveCount(0)`.
- Colors: `toHaveCSS("background-color", "rgb(14, 163, 131)")`.
- Theme: `page.emulateMedia({ colorScheme })`, read `document.documentElement.classList.contains("dark")`; check "no flash" with `page.reload({ waitUntil: "domcontentloaded" })`.
- When seed values change (targets, quantities), expected numbers in other specs move too (e.g. a suggested quantity) — grep the specs.

## Running

```bash
docker compose up -d --wait      # Postgres on :5433
npm run e2e                      # ~2 min: run it in the background
npx playwright test e2e/classes.spec.ts -g "color"   # one test
```

- After regenerating/renumbering a migration, drop the test DB first:
  `docker compose exec -T db psql -U carteira -d postgres -c "drop database if exists carteira_test"`.
- Log noise that is not a failure: `AccessDenied` (the test that rejects an unknown e-mail) and `The destination stream errored while writing data` (navigations cancelling streamed responses).
- Screenshots for a visual check: a throwaway `e2e/zz-*.spec.ts` that calls `page.screenshot({ path: <scratchpad>/…, fullPage: true })` in both color schemes. Delete it afterwards; never commit it. Wait for content (not the loading skeleton) before shooting.

## Definition of done

- [ ] The spec starts with `// covers:` for every page it exercises; `npm run e2e:covers` is green.
- [ ] Locators use roles and accessible names (no CSS selectors for things a user can see).
- [ ] Each acceptance criterion visible in the UI is asserted, including what was stored in the database.
- [ ] No network: quotes from the fake provider, AUVP from fixtures.
- [ ] `npm run e2e` is green, and no throwaway screenshot spec is left in `e2e/`.
