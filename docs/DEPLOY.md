# Deploy: Vercel + Neon + GitHub OAuth

**English** · [Português](DEPLOY.pt-BR.md)

Step by step to publish your own instance. The accounts and secrets are yours; CI does none of this.

## How the deploy works

- Vercel runs the `vercel-build` script from `package.json`: `drizzle-kit migrate && next build`. The migrations in `drizzle/` are applied **before** the build, on every deploy (production and preview).
- To migrate, the script uses `DATABASE_URL_UNPOOLED` (Neon's direct connection, created by the integration) when it exists, else `DATABASE_URL`.
- At runtime the app uses `DATABASE_URL` (Neon's pooled connection).
- The seed does **not** run on deploy. It wipes and recreates everything; run it by hand once, if you want the demo portfolio (see below).

## 1. Vercel project

1. At <https://vercel.com/new>, import your repository (your fork of this template).
2. Framework: **Next.js** (detected). Keep the default build command: Vercel picks up `vercel-build` on its own.
3. Don't deploy yet (or let it fail): the database and the variables are missing.

## 2. Neon database (through the Vercel integration)

1. In the Vercel project: **Storage → Create Database → Neon** (or **Integrations → Neon**).
2. Connect the database to the **Production** and **Preview** environments. The integration creates `DATABASE_URL`, `DATABASE_URL_UNPOOLED` and other `PG*` variables.
3. In the Neon console, create a `dev` branch from `main` for local development and use its connection string in your `.env` (with `?sslmode=require`).

## 3. GitHub OAuth App

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Fill in:
   - Application name: `Carteira`
   - Homepage URL: `https://<your-domain>.vercel.app`
   - Redirect URIs (**Add redirect URI**; no wildcard matching):
     - `https://<your-domain>.vercel.app/api/auth/callback/github`
     - `http://localhost:3000/api/auth/callback/github` (local development)
3. Keep the _Client ID_ and generate a _Client secret_ (it is shown only once).

The same app serves production and localhost: an OAuth App accepts up to 10 redirect URIs.

> Vercel previews get a different URL on every deploy and are not among the redirect URIs, so GitHub sign-in works only on the production domain (and on localhost).

## 4. Environment variables on Vercel

In **Settings → Environment Variables** (Production; Preview too if you want to use previews):

| Variable             | Value                                                       |
| -------------------- | ----------------------------------------------------------- |
| `AUTH_SECRET`        | generate with `npx auth secret` (one value per environment) |
| `AUTH_GITHUB_ID`     | Client ID from step 3                                       |
| `AUTH_GITHUB_SECRET` | Client secret from step 3                                   |
| `ALLOWED_EMAILS`     | primary e-mail(s) of the GitHub account(s), comma separated |
| `BRAPI_TOKEN`        | token from [brapi](https://brapi.dev/dashboard)             |
| `AUVP_SECRET_KEY`    | only if you connect AUVP: see [auvp.md](auvp.md#setup)      |

Do **not** set `E2E` or `QUOTES_PROVIDER` in production: `E2E=true` turns on the password-less test login, and `QUOTES_PROVIDER=fake` replaces real quotes with fixed prices.

`DATABASE_URL` and `DATABASE_URL_UNPOOLED` come from the Neon integration.

## 5. First deploy

1. **Deployments → Redeploy** (or push to `main`).
2. In the build log, look for `migrations applied successfully` before `next build`.

## 6. Demo data in production (optional, once)

The seed loads the demo portfolio (7 classes, 17 example questions, 34 assets, 6 answers, 1 tag limit). **It deletes every table before inserting**: run it only on an empty database, right after the first deploy, and only if you want to start from the demo instead of an empty app.

On your computer, with the production **direct** connection string (`DATABASE_URL_UNPOOLED`) copied from Vercel or Neon:

```bash
DATABASE_URL='postgres://…neon.tech/…?sslmode=require' npm run db:seed
```

The output should be `Seed ok: 7 classes, 17 questions, 34 assets, 6 answers, 1 tag limits`. Then sign in and check the assets at `/ativos`.

## 7. Final check

- [ ] A deploy of `main` goes live with the migrations applied (build log).
- [ ] Signing in with the e-mail in `ALLOWED_EMAILS` works.
- [ ] Signing in with another GitHub account is refused ("Este e-mail não tem acesso.").
- [ ] `/` shows the total value, and "Atualizar cotações" brings real prices.

## 8. Updating your instance

New versions land in [bernardosevero/carteira-auvp](https://github.com/bernardosevero/carteira-auvp) (see [CHANGELOG.md](../CHANGELOG.md)). To bring one into your fork:

1. On GitHub, open your fork and click **Sync fork → Update branch**. With a terminal instead: `git fetch upstream && git merge upstream/main && git push` (`upstream` setup in [CONTRIBUTING.md](../CONTRIBUTING.md#upstream-or-fork)).
2. The push to `main` makes Vercel deploy, and the deploy applies any new migration before the build (look for `migrations applied successfully` in the build log).
3. Locally: `npm install && npm run db:migrate` against your `dev` branch.

Migrations only add tables and columns, so your data stays. If you changed files in your fork and the sync conflicts, merge by hand: keep your changes small and in their own commits so this stays rare.

## Common problems

- **"The redirect_uri is not associated with this application" on GitHub**: the redirect URI from step 3 must match the domain exactly (with `https`, ending in `/api/auth/callback/github`).
- **"Este e-mail não tem acesso." with the right account**: `ALLOWED_EMAILS` must have the **primary** e-mail of the GitHub account (Settings → Emails).
- **Build fails on `drizzle-kit migrate`**: check that the Neon database is connected to the deploy's environment (Production/Preview) and that `DATABASE_URL` exists there.
- **B3 quotes fail**: check `BRAPI_TOKEN`. Without it (or over its limit, HTTP 429) the app tries Yahoo Finance, and if everything fails it keeps the last price.
