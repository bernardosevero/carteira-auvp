# AUVP integration (read only)

The app's server reads data from AUVP's products using **your own** subscriber session. The protocol was first observed in the community project [rod-moraes/mcp-auvp](https://github.com/rod-moraes/mcp-auvp), which is not official. It has no license, so the code here is written from scratch.

| Module     | Code         | API                               | Authentication                            |
| ---------- | ------------ | --------------------------------- | ----------------------------------------- |
| Finanças   | `finance`    | `financas-api.auvp.com.br`        | Bearer (`accessToken` cookie)             |
| Analítica  | `analytics`  | `analitica.auvp.com.br`           | Session cookie + `X-XSRF-TOKEN`           |
| Comunidade | `community`  | `comunidade.auvp.com.br`          | IPS cookie                                |
| Carteira   | `portfolio`  | `ferramentas-backend.auvp.com.br` | Bearer (`localStorage["auvp-web@token"]`) |
| Dicionário | `dictionary` | `worker.auvp.com.br`              | Public                                    |

Read only: `GET` on every module, plus Analítica's `POST /api/bff`, which only aggregates data. Any other method is refused with 405.

> AUVP content that is not public (the guiding questions, your answers, your positions) **never goes into the repository**. It lives only in your instance's database, imported after you connect. Tests and the seed use made-up questions with the same criterion keys.

## Setup

Once per instance:

1. Generate the key and put **the same one** in your local `.env` and in the Vercel variables:
   ```bash
   openssl rand -base64 32
   ```
   `AUVP_SECRET_KEY=<the key>`
2. Apply the migrations (`npm run db:migrate`). Vercel applies them on deploy.
3. In your local `.env`, `DATABASE_URL` must point to **the app's database** (Neon), so the server sees the sessions you store from your computer.
4. Sign-in uses Playwright's Chromium: `npx playwright install chromium`, if you don't have it yet.

## Sign-in and renewal

```bash
npm run auvp:login
```

- Opens a Chromium with its own profile (`~/.carteira-auvp/auvp-profile`, or `AUVP_PROFILE_DIR`).
- Visits Finanças, Analítica, Comunidade and Carteira, in that order. Sign in in the window when asked; the SSO usually covers all of them.
- Each captured session is encrypted (AES-256-GCM) and stored in the `auvp_credentials` table.
- To sign in to some modules only: `npm run auvp:login -- analytics portfolio`.

When a session expires, or AUVP answers 401/403, the routes return 409 with `"error": "expired"`. Run the command again. With the saved profile you usually don't need to type the password.

The sessions give access to your AUVP account: never copy them into logs, issues or the repository. To revoke them, sign out on the AUVP site or delete the rows of `auvp_credentials`. See [SECURITY.md](../SECURITY.md).

## App routes (require signing in to the app)

| Route                                                | What it does                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/auvp/status`                               | Per module: connected, expired, `expiresAt`, `updatedAt`                      |
| `GET /api/auvp/{module}/{path}?query`                | Forwards to the module's API. E.g. `/api/auvp/analytics/api/codes?code=WEGE3` |
| `POST /api/auvp/analytics/api/bff?key=home-rankings` | The only POST allowed                                                         |

Errors: `404 unknown_module`, `409 not_connected`/`expired` (run `npm run auvp:login`), `405 read_only`, `400 bad_path`, `502 http` (with `upstreamStatus`/`upstreamBody`), `502 network`, `504 timeout`. Without an app session, `proxy.ts` redirects to `/login`.

On the server, use the client directly:

```ts
import { auvp } from "@/server/auvp";

const wege = await auvp().get("analytics", "/api/codes", { code: "WEGE3" });
```

## Known Analítica routes

From the mcp-auvp catalog. The shapes of `/api/codes`, `/api/balance`, `/api/dividends`, `/api/fii-summary` and `/api/dres` were confirmed with a real session (required parameters and examples in [auvp-import.md](auvp-import.md#confirmed-calls-real-session-2026-11-03)). The others were not.

With `E2E=true` (tests only), `auvp()` answers Analítica calls with the fixtures in `src/server/auvp/fixtures/` (`fake.ts`), with no network.

- Asset: `/api/codes?code=`, `/api/balance?codes=&indicators=&period=`, `/api/dres`, `/api/dividends?code=&period=5Y`, `/api/share-holders?ticker=`, `/api/fii-summary/:ticker`, `/api/quotes/:ticker?period=`
- Market: `/api/currency-quote?currency=USD`, `/api/rate/list-with-last-value`, `/api/index/list-with-last-quote`
- Rankings (RSC payload, not JSON): `/rankings/{acoes|stocks}/{roe|cagr_receita_5_anos|divida_liquida_ebitda|…}`
- Pages: `/acoes/:ticker`, `/fiis/:ticker`, `/stocks/:ticker`, `/ativos/:ticker`

## Known Carteira routes (ferramentas.auvp)

Routes read from the public JS bundle of `ferramentas.auvp.com.br`, with shapes confirmed with a real session on 2026-11-16. The site calls `ferramentas-backend.auvp.com.br` with `Authorization: Bearer <localStorage["auvp-web@token"]>`.

To see the shape of a response without printing values: `npx tsx scripts/auvp-shape.ts portfolio /auth/me --enum type,diagram,criterias` (in Git Bash, prefix `MSYS_NO_PATHCONV=1`). Anonymized fixtures are in `src/server/auvp/fixtures/portfolio-*.json`.

| Route (`GET`)                      | What it returns                                                                                                                                                                                                                                                          |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/auth/me`                         | The whole user document. The Carteira screen reads everything from here: `assets`, `diagramQuestions`, `investimentGoals`, `preferences`. It also carries e-mail, name, `costs`, `incomes` and `assetsLiabilities` (household budget), which the app **must not store**. |
| `/assets/sugestions?type=&search=` | Search in AUVP's catalog: `[{ _id, name, type, value, ForceStrength? }]`. `name` is the ticker and `value` the current price.                                                                                                                                            |
| `/assets/:assetId/force-strength`  | `{ strength }`: the score AUVP assigns to the asset ("forced score").                                                                                                                                                                                                    |
| `/config/dollar-quote`             | USD quote used by the screen                                                                                                                                                                                                                                             |
| `/users/classification`            | Investor profile (`classificacao`). The app doesn't use it.                                                                                                                                                                                                              |

The site also writes (`POST`/`PATCH`/`DELETE` on `users/assets…`, `wallets/diagrams…`, `users/costs…`, `users/:id`) and computes its own contribution suggestion with `POST users/suggestions`. The app's client refuses any method other than `GET`, so none of these is ever called.

### `/auth/me` → `assets[]`

| Field                    | Type            | Meaning                                                                                                                           |
| ------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `_id`                    | objectId        | Position id, per user                                                                                                             |
| `type`                   | string          | `acoes_nacionais`, `acoes_internacionais`, `fundos_imobiliarios`, `reits`, `rendafixa`, `rendafixa_internacional`, `criptomoedas` |
| `name`                   | string          | The ticker (`WEGE3`, `VOO`, `BTC`). For fixed income, the bond's free-text name                                                   |
| `assetId`                | objectId?       | Catalog item (`/assets/sugestions`). Absent for fixed income                                                                      |
| `amount`                 | number          | Quantity. Fractional for crypto, US stocks and REITs                                                                              |
| `value`                  | number          | **Current value in BRL** (quantity × price, already converted from USD). For fixed income, the typed value                        |
| `strength`               | number \| null  | The score. With answers, it is **yes − no** (like `evaluateScore`). Without answers, the typed score (0–10) or the forced one     |
| `diagramResponses`       | objectId[]?     | The `_id` of the questions answered **yes**                                                                                       |
| `alocation`              | string?         | Fixed income: where the bond is held ("Alocado em")                                                                               |
| `updatedAt`, `updatedBy` | date?, objectId | Last edit                                                                                                                         |

There is no **average price** and no purchase history: the site's "Comprar" button only adds to the quantity.

### `/auth/me` → `diagramQuestions[]` and `investimentGoals[]`

- Question: `{ _id, question, criterias, diagram }`. `diagram` is `diagrama-do-cerrado` (BR and US stocks) or `investimentos-imobiliarios` (FIIs and REITs). Each user edits their own, so the `_id`s are per user and the order is the array's.
- Stock `criterias` use the same labels as the app's rules: `ROE`, `CAGR`, `DIVIDENDOS`, `TAMANHO`, `POUCO ENDIVIDADA`, `GOVERNANÇA`, `INDEPENDÊNCIA`, `PERENIDADE`, `TECNOLOGIA E PESQUISA`, `TEMPO DE MERCADO`, `VANTAGENS COMPETITIVAS`.
- FII `criterias` come **empty**. The site fills them on screen by matching the question text against a default list built into its bundle. An import needs another rule (by order, or by asking the user).
- The tool doesn't tell "no" from "not answered": a question missing from `diagramResponses` counts as no. An asset without `diagramResponses` has no answers.
- Goals: `investimentGoals[]` = `{ type, value }`, in % per asset type, adding up to 100.

### Session and tickers

- The token is a **7-day** JWT (`auvp:login` reads its `exp` without logging the token). There is no refresh: on 401 the site signs out, and the app marks the session `expired`.
- `name` matches `assets.ticker` by exact equality, with no `.SA` suffix, for BR stocks, US stocks, FIIs and crypto (`BTC`). Fixed income has no ticker: the name is free text and matches nothing.

## Asset logos (public, no session)

Checked in the browser on 2026-11-03. Analítica's pages use `GET /api/cdn/images/assets/{TICKER}.svg`, which **needs no session** and redirects to the image:

| Type                 | Example                    | Target                                                         |
| -------------------- | -------------------------- | -------------------------------------------------------------- |
| BR stock             | `WEGE3.svg`                | `cdn.asupernova.com.br/stocks/icons/WEGE3.svg` (56px SVG)      |
| BR ETF               | `BOVA11.svg`, `IVVB11.svg` | `cdn.asupernova.com.br/stocks/icons/{T}.svg`                   |
| FII                  | `HGLG11.svg`, `MXRF11.svg` | the sector's icon, e.g. `/sectors/logistica.svg` (128px SVG)   |
| US ETF               | `VOO.svg`                  | `cdn.asupernova.com.br/stocks/icons/ARCX-VOO.svg`              |
| Stock / REIT         | `AAPL.svg`, `O.svg`        | `cdn.asupernova.com.br/stocks/icons/NAS-AAPL.svg`, `NYS-O.svg` |
| BDR, crypto, unknown | `AAPL34.svg`, `BTC.svg`    | `…/placeholder`, a generic 240×240 PNG (status 200)            |

The app builds the URL with `assetLogoUrl()` (`src/lib/asset-logo.ts`), without calling AUVP from the server: the browser downloads the image directly. `AssetLogo` treats the 240px placeholder as "no logo" and shows the initials. Crypto uses CoinGecko's images, with a fixed list by id. With `QUOTES_PROVIDER=fake` (e2e) there is no URL, and only the initials show.
