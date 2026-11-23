# Suggested answers from AUVP Analítica

With your own AUVP subscription, the app can suggest answers to the questionnaire's objective questions (ROE, CAGR, net debt/EBITDA, dividends, P/VP…) instead of you looking them up by hand. It only reads, and nothing is saved until you confirm. Setup and sessions: [auvp.md](auvp.md).

`importedScore` and `sector` stay manual.

## How it works

- **Screens:** on `/questionario/[assetId]`, "Sugerir pela AUVP" opens a preview with one row per question (suggestion + evidence). On `/questionario`, "Sugerir para todos os incompletos" does the same for every asset of the tab with missing answers. Nothing is stored before "Gravar N respostas".
- **Manual answers win:** an unanswered question comes checked. A question already answered with another value comes **unchecked** and changes only if you check its row. An answer equal to the suggestion shows as "igual à resposta atual".
- **Code:**
  - `src/server/auvp/analytics.ts` makes the calls and normalizes the responses (zod).
  - `src/domain/auvp-answers.ts` (`suggestAnswers`) applies the pure rules.
  - `src/features/questionnaire/` has the server actions `previewAuvpSuggestions`, `previewAuvpSuggestionsForIncomplete` and `applyAuvpAnswers`, and the preview (`auvp-suggest-dialog.tsx`).
- **Errors** become a pt-BR toast: expired session, not connected (both with "Rode `npm run auvp:login`"), timeout, network, upstream status and unexpected shape (`AuvpError("unexpected")`). In the batch, an invalid session stops everything; other errors become a note on the asset.
- **e2e:** with `E2E=true`, the client uses `fakeAnalyticsFetch` (`src/server/auvp/fake.ts`), which answers with captured fixtures and never with the network. The session check stays real, against the test database, encrypted with a fixed e2e key.

## Confirmed calls (real session, 2026-11-03)

Fixtures for WEGE3 and HGLG11 are in `src/server/auvp/fixtures/`, without cookies or account data.

| Call                                                              | Response                                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/codes?code=WEGE3`                                       | `{ symbol, name, fullName, sector, isFund }`. Unknown ticker: **200** with `{ status: 404, body: { message } }`                                                                                                             |
| `GET /api/balance?codes=WEGE3&indicators=roe,…&from=2021&to=2026` | `{ WEGE3: { "2021": { roe: "26.36", … }, …, "2026": {…} } }`: strings, `"---"` when there is no value; the current year = last 12 months. Without `from`/`to` only the current year comes; `period=5Y` or `ANUAL` gives 500 |
| `GET /api/dividends?code=WEGE3&period=5Y&aggregate=ANUAL`         | `{ data: [{ date: "2021", dividend, dy }, …, { date: "Últ. 12M" }], dividends: [{ last_date_prior, payment_date, value, type, … }], lastDividend }`. Without `aggregate`: 400                                               |
| `GET /api/fii-summary/HGLG11`                                     | AI summaries of the management reports: `{ items: [{ label, deliveryDate, urlView, fullContent }], isPremium }`. No metrics: **not used**                                                                                   |
| `GET /api/dres?asset=WEGE3&dre=receita_liquida&period=ANUAL`      | Quarterly and yearly series mixed (`start_date`/`end_date`/`value`). **Not used**: the 5-year CAGR already comes in `/api/balance`                                                                                          |

`/api/balance` indicators read: `roe`, `divida_liquida_ebitda`, `valor_mercado`, `cagr_receita_5_anos`, `cagr_lucro_liquido_5_anos`, `p_vp`. Also available: `dividend_yield`, `vacancia_fisica` and `vacancia_financeira` (FIIs). Not available (they come as `"---"`): founding date, state control and sector average.

## Criterion → field → rule

Each rule's threshold is **the first number in the question text** (`thresholdFrom`). Editing "maior que 5%" to "maior que 10%" changes the rule; the default applies when the text has no number. The criterion is compared ignoring case and accents, within the right questionnaire. With fewer than 3 years of data (ROE, debt), there is no suggestion.

| Questionnaire | Criterion        | Field                                                                          | "Yes" rule                                                       | Default threshold |
| ------------- | ---------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----------------- |
| Stocks        | ROE              | `/api/balance` `roe`, last 5 years                                             | ROE > threshold in ≥ 80% of the years (4 of 5)                   | 5                 |
| Stocks        | CAGR             | `/api/balance` `cagr_receita_5_anos`, `cagr_lucro_liquido_5_anos`, latest year | revenue **or** earnings > threshold                              | 5                 |
| Stocks        | DIVIDENDOS       | `/api/dividends` `data` (full years), last 5                                   | paid dividends in ≥ threshold years                              | 4                 |
| Stocks        | TAMANHO          | `/api/balance` `valor_mercado`, latest year                                    | market value ≥ R$ threshold billion                              | 10                |
| Stocks        | POUCO ENDIVIDADA | `/api/balance` `divida_liquida_ebitda`, last 5 years                           | below threshold in every year                                    | 2                 |
| FIIs          | P/VP             | `/api/balance` `p_vp`, latest year                                             | P/VP < threshold                                                 | 1                 |
| FIIs          | Dividendos       | `/api/dividends` `dividends[].last_date_prior` (months with a record date)     | income in ≥ 10 months of each of the last _threshold_ full years | 4                 |

**No suggestion** (they stay manual):

- Subjective: TECNOLOGIA E PESQUISA, VANTAGENS COMPETITIVAS, GOVERNANÇA, Localização and Propriedades.
- No data in Analítica:
  - TEMPO DE MERCADO: Analítica has no founding date.
  - INDEPENDÊNCIA: no state control.
  - PERENIDADE: would need a sector table of its own.
  - Dependência: there is vacancy, but not the number of properties and tenants.
  - Setor: there is no segment yield average.

With a real session, WEGE3 gets 5 suggestions (all "yes") and HGLG11 gets 2 (P/VP 0.89 and monthly income 2022–2025).

## Public alternatives (if the internal API changes or goes away)

Analítica's API is internal: not documented, not official, and it may change without notice. If it does:

- **brapi** (already used for quotes): basic fundamentals and dividends of BR stocks on the paid plan.
- **CVM open data** (`dados.cvm.gov.br`): DFP/ITR with the balance sheets and income statements of every listed company → ROE, CAGR, debt/EBITDA computed in the app. Free and stable, but needs an ETL.
- **B3** (FII reports) and **Fundos.NET**: P/VP, dividends and monthly reports of FIIs.
- **Status Invest / Fundamentus**: no official API (fragile scraping), not recommended.
