# Carteira — Notas & Aportes

App pessoal que substitui a planilha "Carteira — Notas & Aportes": alocação por **classe estratégica**, notas por questionário e sugestão de aportes (só compra). Especificação completa na issue #1.

Stack: Next.js 16 (App Router) · TypeScript strict · Tailwind 4 + shadcn/ui · Postgres (Neon) + Drizzle · Auth.js (GitHub) · Vitest · Playwright · npm.

## Setup local

Pré-requisitos: Node 24+ e Docker (ou um banco no Neon).

```bash
npm install
cp .env.example .env          # preencha as variáveis (ver abaixo)
docker compose up -d --wait   # Postgres em localhost:5433 (pule se usar Neon)
npm run db:migrate
npm run db:seed               # 7 classes, 17 questions, 41 assets, 6 answers, 1 tag limit
npm run dev                   # http://localhost:3000
```

Para usar o **Neon**, aponte `DATABASE_URL` para a connection string do projeto (com `?sslmode=require`) e pule o `docker compose`.

### Login com GitHub

1. Use o OAuth App de produção (ver `docs/DEPLOY.md`) com uma redirect URI a mais: `http://localhost:3000/api/auth/callback/github`. Um OAuth App aceita até 10 redirect URIs, então o mesmo app serve para os dois ambientes.
2. Preencha `AUTH_GITHUB_ID` (Client ID), `AUTH_GITHUB_SECRET` (gere um _client secret_) e gere `AUTH_SECRET` com `npx auth secret`.
3. Só e-mails listados em `ALLOWED_EMAILS` conseguem entrar. Vale o **e-mail principal** da conta GitHub (mesmo se for privado no perfil).

## Variáveis de ambiente

| Variável                                | Uso                                                                                                                                 |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Postgres (Neon em produção; `postgres://carteira:carteira@localhost:5433/carteira` no docker)                                       |
| `AUTH_SECRET`                           | Segredo do Auth.js (`npx auth secret`)                                                                                              |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | OAuth App do GitHub                                                                                                                 |
| `ALLOWED_EMAILS`                        | E-mails autorizados, separados por vírgula                                                                                          |
| `BRAPI_TOKEN`                           | Token da brapi (cotações B3) — só no servidor                                                                                       |
| `QUOTES_PROVIDER`                       | `live` (padrão) ou `fake` (preços fixos, sem rede; usado nos e2e)                                                                   |
| `E2E`                                   | `true` habilita o login de teste (credentials). **Nunca** ligar em produção                                                         |
| `E2E_DATABASE_URL`                      | Opcional: banco dos e2e (padrão `…localhost:5433/carteira_test`)                                                                    |
| `AUVP_SECRET_KEY`                       | Chave (32 bytes base64) que criptografa as sessões da AUVP. **Igual** na Vercel e no `.env` local. Ver [docs/auvp.md](docs/auvp.md) |

## Comandos

| Comando                       | O que faz                                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Servidor de desenvolvimento                                                                                         |
| `npm run build` / `npm start` | Build e servidor de produção                                                                                        |
| `npm run lint`                | ESLint                                                                                                              |
| `npm run typecheck`           | Gera tipos de rota do Next e roda `tsc --noEmit`                                                                    |
| `npm test`                    | Testes unitários (Vitest, `src/**/*.test.ts`)                                                                       |
| `npm run e2e`                 | Playwright (precisa do Postgres do docker rodando)                                                                  |
| `npm run db:generate`         | Gera migração em `drizzle/` a partir de `src/db/schema.ts`                                                          |
| `npm run db:migrate`          | Aplica as migrações                                                                                                 |
| `npm run db:seed`             | Limpa e recria a carteira de demonstração (idempotente)                                                             |
| `npm run db:studio`           | Drizzle Studio                                                                                                      |
| `npm run auvp:login`          | Abre o navegador para logar na AUVP e salva as sessões (criptografadas) no banco — ver [docs/auvp.md](docs/auvp.md) |

## Testes end-to-end

`npm run e2e` sobe o app na porta 3100 (`next dev` local; `build` + `start` no CI) com `E2E=true`, `QUOTES_PROVIDER=fake` e um banco **separado** (`carteira_test`, criado automaticamente). O `globalSetup` aplica as migrações e roda o seed.

Nos specs, importe de `e2e/fixtures.ts`:

- `page` já vem logada (login de teste com `e2e@carteira.test`);
- `db` é o banco de teste **re-semeado antes de cada teste** — use para preparar dados;
- `login(page, email?)` para logar outra página manualmente.

Os testes rodam em série (1 worker), num viewport de celular.

## Arquitetura

> Mantenha este diagrama atualizado: todo PR que muda camadas, rotas, tabelas ou serviços externos atualiza o bloco abaixo (ver `AGENTS.md`).

```mermaid
flowchart TD
  user([Celular / navegador])

  subgraph next["Next.js 16 — App Router (Vercel)"]
    proxy["proxy.ts<br/>Auth.js: exige login exceto /login e /api/auth"]
    pages["src/app/(app)/<br/>páginas: / · /aporte · /ativos · /classes · /questionario"]
    features["src/features/#lt;área#gt;/<br/>componentes · queries · server actions (zod)"]
    domain["src/domain/<br/>regras puras: score · allocation · contribution · auvp-answers · fixed-income"]
    portfolio["src/server/portfolio.ts<br/>loadPortfolio()"]
    quotes["src/server/quotes/<br/>cache de 15 min · getQuotes · refreshQuotes"]
    auvp["src/server/auvp/<br/>cliente AUVP só leitura · analytics (dados do questionário)<br/>E2E=true: fixtures, sem rede"]
    auvpApi["src/app/api/auvp/*<br/>status + proxy de leitura"]
    db[("Postgres — Drizzle<br/>classes · assets · tag_limits · questions · answers · quotes · auvp_credentials")]
  end

  subgraph ext["Serviços externos"]
    github["GitHub OAuth"]
    brapi["brapi (B3)"]
    yahoo["Yahoo Finance (EUA · USD/BRL fallback)"]
    coingecko["CoinGecko (cripto)"]
    awesome["AwesomeAPI (USD/BRL)"]
    auvpExt["AUVP: Analítica · Finanças · Comunidade · Carteira"]
  end

  login["npm run auvp:login<br/>(computador do dono, Playwright)"]

  user --> proxy --> pages --> features
  proxy -. login .-> github
  user -. "logos dos ativos (img pública, sem sessão)" .-> auvpExt & coingecko
  features -- "evaluatePortfolio / calculateContribution (com tag_limits) / suggestAnswers" --> domain
  features --> portfolio
  features -- "CRUD (server actions)" --> db
  portfolio --> db
  portfolio --> quotes
  quotes --> db
  quotes --> brapi & yahoo & coingecko & awesome
  auvpApi --> auvp
  features -- "Sugerir pela AUVP (questionário)" --> auvp
  auvp -- "sessões criptografadas" --> db
  auvp --> auvpExt
  login -- "grava sessões" --> db
```

Fluxo de uma tela: a página (Server Component) chama `queries` da feature → `loadPortfolio()` junta banco + cotações → `src/domain` calcula (sem I/O) → a página renderiza. Escritas passam por server actions que validam com zod, exigem login (`requireUser`) e chamam `revalidatePath`.

## Estrutura

```
src/
  app/(app)/        rotas autenticadas (layout com navegação)
  app/login/        tela de login
  auth.ts, proxy.ts Auth.js + proteção de rotas (proxy = antigo middleware no Next 16)
  components/ui/    shadcn/ui
  db/               schema, cliente e seed (Drizzle)
  domain/           regras puras (types, score, allocation, contribution, fixed-income)
  features/<área>/  actions, queries e componentes de cada tela (nomes em inglês)
  server/           código só de servidor (auth, cotações, carteira)
e2e/                Playwright
drizzle/            migrações
docs/               deploy (DEPLOY.md) e avaliação da importação da AUVP (auvp-import.md)
```

Arquivos de **contrato** (só mudam pela issue #2): `src/db/schema.ts`, `src/domain/types.ts`, `src/components/ui/**`, `src/app/(app)/layout.tsx`, `src/components/app-nav.tsx`, `package.json`, `e2e/fixtures.ts`.

Código interno em inglês (identificadores, banco, comentários, testes); só textos de tela, URLs e dados ficam em pt-BR. O mapa de nomes das issues (pt-BR) para o código está no `AGENTS.md`.
