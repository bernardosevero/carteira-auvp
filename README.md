# carteira-auvp

**English** · [Português](README.pt-BR.md)

A self-hosted app that balances an investment portfolio you already built: you group your assets into **strategic classes** with a target for each, score the assets with yes/no questionnaires, and type how much you are investing this month. The app tells you what to buy so the portfolio gets closer to the targets, **only buying, never selling**.

> **Made for Brazilian clients of [AUVP](https://auvp.com.br)**, who already use its class-based portfolio method and scoring questionnaires. The interface is in Brazilian Portuguese only, and amounts are in BRL. This project is **not affiliated with, maintained or endorsed by AUVP**.

<p align="center">
  <img src="docs/images/allocation-light.png" alt="Allocation screen on a phone: total value, classes with current vs target percentage" width="280">
  <img src="docs/images/contribution-dark.png" alt="Contribution screen on a phone, dark theme: suggested purchases for R$ 1.000" width="280">
</p>

Each person runs **their own instance**: a fork of this repo, their own Postgres database (Neon) and deploy (Vercel), or just Docker on their computer. Nobody else's data passes through the maintainer.

## What it does

- **Classes, not asset types.** Each asset belongs to exactly one class you define, whatever the market calls it. A fixed-income ETF can count as fixed income, and a bitcoin ETF as crypto. The targets of all classes add up to 100%.
- **Scores.** Classes in _questionnaire_ mode weigh their assets by a score: one point per "yes", minus one per "no". Classes in _manual_ mode use a weight you type.
- **Contribution suggestion.** Type an amount and get the purchases: how many shares of each asset, at what price, and the percentage before and after.
- **Limits by tag** (e.g. at most 20% in one sector), **minimum purchase** per class or asset, and **fixed income** with indexer, rate and maturity.
- **Quotes** from brapi (B3), Yahoo Finance (US and fallback), CoinGecko (crypto), CVM (investment funds) and AwesomeAPI (USD/BRL), cached for 15 minutes (6 hours for funds, which CVM publishes once a day).
- **AUVP, read only.** After you connect your account, the app can suggest questionnaire answers from AUVP's Analítica data (ROE, CAGR, dividends, P/VP…). It never writes to AUVP. See [docs/auvp.md](docs/auvp.md).

The app does not pick assets and does not recommend anything outside your portfolio: it splits the money among the assets you registered, following the rules you set.

## How the contribution is calculated

The full rules live in [`src/domain/contribution.ts`](src/domain/contribution.ts) and its tests. In short:

1. **Value after** = current portfolio value + the amount.
2. **Each class** should end at `target × value after`. Assets that can't receive money (they don't accept contributions, or have weight 0) count as already held, so the class can still invest `max(0, class goal − their value)`.
3. **Each eligible asset** should end at that investable amount × its weight ÷ the sum of eligible weights in the class. Its **deficit** is `max(0, asset goal − current value)`.
4. The amount is split **in proportion to the deficits**, capped at the deficits themselves, so no asset or class passes its target.
5. **Rounding**: B3 assets buy whole shares, US assets and crypto buy fractions (6 decimals), and fixed income buys by value. The leftover cash buys one more share, or fraction, of the asset with the largest remaining deficit, again and again, until nothing fits.
6. **Tag limits** are hard caps: no purchase takes a tag past its share of the portfolio, and what doesn't fit goes to the other assets of the class, or stays as leftover. A purchase below its **minimum** is skipped, and its money goes to the rest of the class first, then to the other classes.
7. **Blocked** when the amount is ≤ 0, the targets don't add up to 100%, an asset has no class, a questionnaire asset has neither full answers nor an imported score, or an eligible asset has no quote. **Warnings** show a class with a target but nothing eligible, no deficit at all, or assets whose score is unverified.

## Install

You need **Node 24+** and either **Docker** (local Postgres) or a **[Neon](https://neon.tech)** database.

```bash
git clone https://github.com/<you>/carteira-auvp.git   # your fork
cd carteira-auvp
npm install
cp .env.example .env          # fill in the variables below
docker compose up -d --wait   # Postgres on localhost:5433 (skip if you use Neon)
npm run db:migrate
npm run db:seed               # demo portfolio: 7 classes, 17 questions, 34 assets
npm run dev                   # http://localhost:3000
```

The seed **deletes everything** and loads a made-up demo portfolio, so you can try the app before typing your own. Run it only on an empty database.

To use **Neon** instead of Docker, set `DATABASE_URL` to your project's connection string (with `?sslmode=require`) and skip `docker compose`.

To publish your instance on **Vercel + Neon** with GitHub login, follow [docs/DEPLOY.md](docs/DEPLOY.md) ([Português](docs/DEPLOY.pt-BR.md)). An installer (`npm create carteira-auvp`) is planned.

### GitHub login

1. Create a GitHub OAuth App (steps in [docs/DEPLOY.md](docs/DEPLOY.md#3-github-oauth-app)) with the redirect URI `http://localhost:3000/api/auth/callback/github`.
2. Fill in `AUTH_GITHUB_ID` and `AUTH_GITHUB_SECRET`, and generate `AUTH_SECRET` with `npx auth secret`.
3. Only the e-mails in `ALLOWED_EMAILS` can sign in. Use the **primary** e-mail of the GitHub account, even if it is private on your profile.

### First steps with your own data

Skip the seed and the home page shows these steps in order:

1. **Classes** (`/classes`): one per strategic class, with a target. The targets add up to 100%. Pick _questionnaire_ mode (Stocks or FIIs) where assets are scored, _manual_ where you type a weight.
2. **Questions** (`/questionario/perguntas`): type the questions of your questionnaires, in the order you answer them. AUVP's own question texts never ship in this repo. Name the criterion `ROE`, `CAGR`, `DIVIDENDOS`, `TAMANHO`, `POUCO ENDIVIDADA` (stocks) or `P/VP`, `DIVIDENDOS` (FIIs) and "Sugerir pela AUVP" can answer it (see [docs/auvp-import.md](docs/auvp-import.md)).
3. **Assets** (`/ativos/novo`): ticker, class, quantity and average price. B3 tickers are quoted even without `BRAPI_TOKEN` (Yahoo Finance fallback). An investment fund uses the source **Fundo** and its CNPJ; funds with several subclasses have no automatic quote, so add those as **Manual**.
4. **Answers** (`/questionario`): by hand, or with "Sugerir pela AUVP" after `npm run auvp:login`.
5. **Contribution** (`/aporte`): type the amount, then "Registrar" each purchase you make to update the quantity and average price.

## Environment variables

| Variable                                | Use                                                                                                                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Postgres (Neon in production; `postgres://carteira:carteira@localhost:5433/carteira` with Docker)                                      |
| `AUTH_SECRET`                           | Auth.js secret (`npx auth secret`)                                                                                                     |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | GitHub OAuth App                                                                                                                       |
| `ALLOWED_EMAILS`                        | E-mails allowed to sign in, comma separated                                                                                            |
| `BRAPI_TOKEN`                           | [brapi](https://brapi.dev) token for B3 quotes (server only)                                                                           |
| `QUOTES_PROVIDER`                       | `live` (default) or `fake` (fixed prices, no network; used by e2e)                                                                     |
| `E2E`                                   | `true` turns on the password-less test login. **Never** in production                                                                  |
| `E2E_DATABASE_URL`                      | Optional: e2e database (default `…localhost:5433/carteira_test`)                                                                       |
| `AUVP_SECRET_KEY`                       | 32-byte base64 key that encrypts your AUVP sessions. **The same** on Vercel and in your local `.env`. See [docs/auvp.md](docs/auvp.md) |

## Commands

| Command                           | What it does                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Development server                                                                                        |
| `npm run build` / `npm start`     | Production build and server                                                                               |
| `npm run format` / `format:check` | Prettier                                                                                                  |
| `npm run lint`                    | ESLint, including the layer rules (`src/domain` is pure, pages don't touch the db)                        |
| `npm run typecheck`               | Next route types + `tsc --noEmit`                                                                         |
| `npm test` / `test:coverage`      | Vitest unit tests; coverage must stay ≥ 95% in `src/domain`                                               |
| `npm run e2e`                     | Playwright (needs the Docker Postgres)                                                                    |
| `npm run e2e:covers`              | Fails if a page in `src/app` has no e2e spec with `// covers: /route`                                     |
| `npm run db:generate`             | New migration in `drizzle/` from `src/db/schema.ts`                                                       |
| `npm run db:migrate`              | Applies migrations                                                                                        |
| `npm run db:seed`                 | Wipes the database and loads the demo portfolio                                                           |
| `npm run db:studio`               | Drizzle Studio                                                                                            |
| `npm run auvp:login`              | Opens a browser to sign in to AUVP and stores the (encrypted) sessions — see [docs/auvp.md](docs/auvp.md) |
| `npx changeset`                   | Describes a change for the changelog ([.changeset/README.md](.changeset/README.md))                       |

## End-to-end tests

`npm run e2e` starts the app on port 3100 (`next dev` locally, `build` + `start` in CI) with `E2E=true`, `QUOTES_PROVIDER=fake` and a **separate** database (`carteira_test`, created on demand). The global setup applies the migrations and runs the seed.

In specs, import from `e2e/fixtures.ts`:

- `page` is already signed in (test login as `e2e@carteira.test`);
- `db` is the test database, **reseeded before each test**: use it to set up data;
- `login(page, email?)` signs another page in.

Tests run one at a time, in a phone viewport.

## Architecture

> Keep this diagram true: a PR that adds or removes a layer, route, table or external service updates it (see `AGENTS.md`).

```mermaid
flowchart TD
  user([Phone / browser])

  subgraph next["Next.js 16 — App Router (Vercel)"]
    proxy["proxy.ts<br/>Auth.js: sign-in required except /login and /api/auth"]
    pages["src/app/(app)/<br/>pages: / · /aporte · /ativos · /classes · /questionario · /sobre"]
    features["src/features/#lt;area#gt;/<br/>components · queries · server actions (zod)"]
    domain["src/domain/<br/>pure rules: score · allocation · contribution · auvp-answers · fixed-income"]
    portfolio["src/server/portfolio.ts<br/>loadPortfolio()"]
    quotes["src/server/quotes/<br/>15-min cache (funds 6 h) · getQuotes · refreshQuotes"]
    auvp["src/server/auvp/<br/>read-only AUVP client · analytics (questionnaire data)<br/>E2E=true: fixtures, no network"]
    auvpApi["src/app/api/auvp/*<br/>status + read proxy"]
    db[("Postgres — Drizzle<br/>classes · assets · tag_limits · questions · answers · quotes · auvp_credentials")]
  end

  subgraph ext["External services"]
    github["GitHub OAuth"]
    brapi["brapi (B3)"]
    yahoo["Yahoo Finance (US · USD/BRL fallback)"]
    coingecko["CoinGecko (crypto)"]
    cvm["CVM open data (investment funds)"]
    awesome["AwesomeAPI (USD/BRL)"]
    auvpExt["AUVP: Analítica · Finanças · Comunidade · Carteira"]
  end

  login["npm run auvp:login<br/>(your computer, Playwright)"]

  user --> proxy --> pages --> features
  proxy -. sign-in .-> github
  user -. "asset logos (public images, no session)" .-> auvpExt & coingecko
  features -- "evaluatePortfolio / calculateContribution (with tag_limits) / suggestAnswers" --> domain
  features --> portfolio
  features -- "CRUD (server actions)" --> db
  portfolio --> db
  portfolio --> quotes
  quotes --> db
  quotes --> brapi & yahoo & coingecko & cvm & awesome
  auvpApi --> auvp
  features -- "Suggest from AUVP (questionnaire)" --> auvp
  auvp -- "encrypted sessions" --> db
  auvp --> auvpExt
  login -- "stores sessions" --> db
```

How a screen works: the page (a Server Component) calls the feature's `queries` → `loadPortfolio()` joins the database and the quotes → `src/domain` computes, with no I/O → the page renders. Writes go through server actions that validate with zod, require a signed-in user (`requireUser`) and call `revalidatePath`.

## Layout

```
src/
  app/(app)/        signed-in routes (layout with navigation); URLs in pt-BR
  app/login/        sign-in page
  auth.ts, proxy.ts Auth.js + route protection (proxy is Next 16's middleware)
  components/ui/    shadcn/ui
  db/               schema, client and seed (Drizzle)
  domain/           pure rules (types, score, allocation, contribution, fixed-income, auvp-answers)
  features/<area>/  actions, queries and components of each screen
  server/           server-only code (auth, quotes, AUVP, portfolio loader)
e2e/                Playwright
drizzle/            migrations
docs/               deploy guide and AUVP integration notes
```

Code is in English (identifiers, database, comments, tests). Only what the user sees is in Brazilian Portuguese: screen text, URLs and user data.

## Contributing

Issues and PRs are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) ([Português](CONTRIBUTING.pt-BR.md)) first, and [SECURITY.md](SECURITY.md) before posting anything that involves AUVP sessions or secrets.

## License

[MIT](LICENSE)
