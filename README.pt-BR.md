# carteira-auvp

[English](README.md) · **Português**

Um app que você hospeda e que balanceia a carteira de investimentos que você já montou: você agrupa os ativos em **classes estratégicas**, cada uma com uma meta, dá notas aos ativos com questionários de sim/não e informa quanto vai aportar no mês. O app diz o que comprar para a carteira chegar mais perto das metas, **só comprando, nunca vendendo**.

> **Feito para brasileiros clientes da [AUVP](https://auvp.com.br)**, que já usam o método de carteira por classes e os questionários de notas. A interface é só em português, e os valores são em reais. Este projeto **não é afiliado à AUVP, nem mantido ou aprovado por ela**.

<p align="center">
  <img src="docs/images/allocation-light.png" alt="Tela de alocação no celular: patrimônio e classes com o percentual atual e a meta" width="280">
  <img src="docs/images/contribution-dark.png" alt="Tela de aporte no celular, tema escuro: compras sugeridas para R$ 1.000" width="280">
</p>

Cada pessoa roda **a própria instância**: um fork deste repositório, com o próprio banco Postgres (Neon) e o próprio deploy (Vercel), ou só o Docker no computador. Nenhum dado de outra pessoa passa pelo mantenedor.

## O que ele faz

- **Classes, não tipos de ativo.** Cada ativo pertence a exatamente uma classe que você define, seja qual for o tipo de papel. Um ETF de renda fixa pode contar como renda fixa, e um ETF de bitcoin como cripto. As metas de todas as classes somam 100%.
- **Notas.** Classes no modo _questionário_ pesam os ativos pela nota: um ponto por "sim", menos um por "não". Classes no modo _manual_ usam um peso que você digita.
- **Sugestão de aporte.** Digite um valor e veja as compras: quantas cotas de cada ativo, a que preço, e o percentual antes e depois.
- **Limites por tag** (ex.: no máximo 20% num setor), **compra mínima** por classe ou ativo e **renda fixa** com indexador, taxa e vencimento.
- **Cotações** da brapi (B3), do Yahoo Finance (EUA e reserva), da CoinGecko (cripto), da CVM (fundos de investimento) e da AwesomeAPI (dólar), com cache de 15 minutos (6 horas para fundos, que a CVM publica uma vez por dia).
- **AUVP, só leitura.** Depois que você conecta a sua conta, o app pode sugerir respostas dos questionários a partir dos dados da Analítica (ROE, CAGR, dividendos, P/VP…). Ele nunca escreve na AUVP. Veja [docs/auvp.md](docs/auvp.md) (em inglês).

O app não escolhe ativos nem recomenda nada fora da sua carteira: ele divide o dinheiro entre os ativos que você cadastrou, seguindo as regras que você definiu.

## Como o aporte é calculado

As regras completas estão em [`src/domain/contribution.ts`](src/domain/contribution.ts) e nos testes dele. Em resumo:

1. **Patrimônio depois** = patrimônio atual + aporte.
2. **Cada classe** deve terminar em `meta × patrimônio depois`. Ativos que não podem receber dinheiro (não aceitam aporte ou têm peso 0) contam como já investidos, então a classe ainda pode investir `max(0, alvo da classe − valor deles)`.
3. **Cada ativo elegível** deve terminar nesse valor investível × seu peso ÷ a soma dos pesos elegíveis da classe. O **déficit** é `max(0, alvo do ativo − valor atual)`.
4. O aporte é dividido **na proporção dos déficits**, limitado aos próprios déficits, então nenhum ativo ou classe passa da meta.
5. **Arredondamento**: ativos da B3 compram cotas inteiras, EUA e cripto compram frações (6 casas) e renda fixa compra por valor. A sobra compra mais uma cota, ou fração, do ativo com o maior déficit restante, repetidamente, até nada mais caber.
6. **Limites por tag** são tetos: nenhuma compra leva uma tag além da sua fatia da carteira, e o que não cabe vai para os outros ativos da classe, ou vira sobra. Uma compra abaixo do **mínimo** é pulada, e o dinheiro dela vai primeiro para o resto da classe, depois para as outras classes.
7. **Bloqueia** quando o aporte é ≤ 0, as metas não somam 100%, um ativo não tem classe, um ativo de questionário não tem nem as respostas completas nem nota importada, ou um ativo elegível está sem cotação. **Avisa** quando uma classe tem meta mas nenhum ativo elegível, quando não há déficit nenhum ou quando há notas não verificadas.

## Instalação

Você precisa do **Node 24+** e do **Docker** (Postgres local) ou de um banco no **[Neon](https://neon.tech)**.

```bash
git clone https://github.com/<voce>/carteira-auvp.git   # o seu fork
cd carteira-auvp
npm install
cp .env.example .env          # preencha as variáveis abaixo
docker compose up -d --wait   # Postgres em localhost:5433 (pule se usar o Neon)
npm run db:migrate
npm run db:seed               # carteira de demonstração: 7 classes, 17 perguntas, 34 ativos
npm run dev                   # http://localhost:3000
```

O seed **apaga tudo** e carrega uma carteira de demonstração inventada, para você experimentar o app antes de digitar a sua. Rode só num banco vazio.

Para usar o **Neon** em vez do Docker, aponte `DATABASE_URL` para a connection string do seu projeto (com `?sslmode=require`) e pule o `docker compose`.

Para publicar a sua instância na **Vercel + Neon** com login pelo GitHub, siga o [docs/DEPLOY.pt-BR.md](docs/DEPLOY.pt-BR.md). Um instalador (`npm create carteira-auvp`) está nos planos.

### Login com GitHub

1. Crie um OAuth App no GitHub (passos no [docs/DEPLOY.pt-BR.md](docs/DEPLOY.pt-BR.md#3-oauth-app-do-github)) com a redirect URI `http://localhost:3000/api/auth/callback/github`.
2. Preencha `AUTH_GITHUB_ID` e `AUTH_GITHUB_SECRET`, e gere o `AUTH_SECRET` com `npx auth secret`.
3. Só os e-mails de `ALLOWED_EMAILS` conseguem entrar. Use o e-mail **principal** da conta do GitHub, mesmo que ele seja privado no perfil.

### Primeiros passos com os seus dados

Sem o seed, a página inicial mostra estes passos, nesta ordem:

1. **Classes** (`/classes`): uma por classe estratégica, com a meta. As metas somam 100%. Escolha o modo _questionário_ (Ações ou FIIs) onde os ativos ganham nota, e _manual_ onde você digita um peso.
2. **Perguntas** (`/questionario/perguntas`): digite as perguntas dos seus questionários, na ordem em que você responde. Os textos das perguntas da AUVP nunca entram neste repo. Com o critério `ROE`, `CAGR`, `DIVIDENDOS`, `TAMANHO`, `POUCO ENDIVIDADA` (ações) ou `P/VP`, `DIVIDENDOS` (FIIs), o "Sugerir pela AUVP" responde a pergunta (veja [docs/auvp-import.md](docs/auvp-import.md)).
3. **Ativos** (`/ativos/novo`): ticker, classe, quantidade e preço médio. Os tickers da B3 têm cotação mesmo sem `BRAPI_TOKEN` (o Yahoo Finance é o reserva). Um fundo de investimento usa a fonte **Fundo** e o CNPJ dele; fundos com várias subclasses não têm cotação automática, então cadastre esses como **Manual**.
4. **Respostas** (`/questionario`): à mão, ou com "Sugerir pela AUVP" depois do `npm run auvp:login`.
5. **Aporte** (`/aporte`): digite o valor e use "Registrar" em cada compra feita, para atualizar a quantidade e o preço médio.

## Variáveis de ambiente

| Variável                                | Uso                                                                                                                                             |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                          | Postgres (Neon em produção; `postgres://carteira:carteira@localhost:5433/carteira` no Docker)                                                   |
| `AUTH_SECRET`                           | Segredo do Auth.js (`npx auth secret`)                                                                                                          |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | OAuth App do GitHub                                                                                                                             |
| `ALLOWED_EMAILS`                        | E-mails que podem entrar, separados por vírgula                                                                                                 |
| `BRAPI_TOKEN`                           | Token da [brapi](https://brapi.dev) para as cotações da B3 (só no servidor)                                                                     |
| `QUOTES_PROVIDER`                       | `live` (padrão) ou `fake` (preços fixos, sem rede; usado nos e2e)                                                                               |
| `E2E`                                   | `true` liga o login de teste sem senha. **Nunca** em produção                                                                                   |
| `E2E_DATABASE_URL`                      | Opcional: banco dos e2e (padrão `…localhost:5433/carteira_test`)                                                                                |
| `AUVP_SECRET_KEY`                       | Chave de 32 bytes em base64 que criptografa as suas sessões da AUVP. **A mesma** na Vercel e no `.env` local. Veja [docs/auvp.md](docs/auvp.md) |

## Comandos

| Comando                           | O que faz                                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                     | Servidor de desenvolvimento                                                                                   |
| `npm run build` / `npm start`     | Build e servidor de produção                                                                                  |
| `npm run format` / `format:check` | Prettier                                                                                                      |
| `npm run lint`                    | ESLint, com as regras de camadas (`src/domain` é puro, páginas não acessam o banco)                           |
| `npm run typecheck`               | Tipos de rota do Next + `tsc --noEmit`                                                                        |
| `npm test` / `test:coverage`      | Testes unitários (Vitest); a cobertura precisa ficar ≥ 95% em `src/domain`                                    |
| `npm run e2e`                     | Playwright (precisa do Postgres do Docker)                                                                    |
| `npm run e2e:covers`              | Falha se uma página de `src/app` não tiver spec e2e com `// covers: /rota`                                    |
| `npm run db:generate`             | Nova migração em `drizzle/` a partir de `src/db/schema.ts`                                                    |
| `npm run db:migrate`              | Aplica as migrações                                                                                           |
| `npm run db:seed`                 | Apaga o banco e carrega a carteira de demonstração                                                            |
| `npm run db:studio`               | Drizzle Studio                                                                                                |
| `npm run auvp:login`              | Abre o navegador para entrar na AUVP e guarda as sessões (criptografadas) — veja [docs/auvp.md](docs/auvp.md) |
| `npx changeset`                   | Descreve uma mudança para o changelog ([.changeset/README.md](.changeset/README.md))                          |

## Testes end-to-end

`npm run e2e` sobe o app na porta 3100 (`next dev` localmente, `build` + `start` no CI) com `E2E=true`, `QUOTES_PROVIDER=fake` e um banco **separado** (`carteira_test`, criado na hora). O setup global aplica as migrações e roda o seed.

Nos specs, importe de `e2e/fixtures.ts`:

- `page` já vem logada (login de teste com `e2e@carteira.test`);
- `db` é o banco de teste, **re-semeado antes de cada teste**: use para preparar dados;
- `login(page, email?)` loga outra página.

Os testes rodam um de cada vez, num viewport de celular.

## Arquitetura

> Mantenha este diagrama igual ao do [README em inglês](README.md#architecture): um PR que muda camadas, rotas, tabelas ou serviços externos atualiza os dois.

```mermaid
flowchart TD
  user([Celular / navegador])

  subgraph next["Next.js 16 — App Router (Vercel)"]
    proxy["proxy.ts<br/>Auth.js: exige login exceto /login e /api/auth"]
    pages["src/app/(app)/<br/>páginas: / · /aporte · /ativos · /classes · /questionario · /sobre"]
    features["src/features/#lt;área#gt;/<br/>componentes · queries · server actions (zod)"]
    domain["src/domain/<br/>regras puras: score · allocation · contribution · auvp-answers · fixed-income"]
    portfolio["src/server/portfolio.ts<br/>loadPortfolio()"]
    quotes["src/server/quotes/<br/>cache de 15 min (fundos 6 h) · getQuotes · refreshQuotes"]
    auvp["src/server/auvp/<br/>cliente AUVP só leitura · analytics (dados do questionário)<br/>E2E=true: fixtures, sem rede"]
    auvpApi["src/app/api/auvp/*<br/>status + proxy de leitura"]
    db[("Postgres — Drizzle<br/>classes · assets · tag_limits · questions · answers · quotes · auvp_credentials")]
  end

  subgraph ext["Serviços externos"]
    github["GitHub OAuth"]
    brapi["brapi (B3)"]
    yahoo["Yahoo Finance (EUA · reserva do dólar)"]
    coingecko["CoinGecko (cripto)"]
    cvm["Dados abertos da CVM (fundos de investimento)"]
    awesome["AwesomeAPI (dólar)"]
    auvpExt["AUVP: Analítica · Finanças · Comunidade · Carteira"]
  end

  login["npm run auvp:login<br/>(seu computador, Playwright)"]

  user --> proxy --> pages --> features
  proxy -. login .-> github
  user -. "logos dos ativos (imagens públicas, sem sessão)" .-> auvpExt & coingecko
  features -- "evaluatePortfolio / calculateContribution (com tag_limits) / suggestAnswers" --> domain
  features --> portfolio
  features -- "CRUD (server actions)" --> db
  portfolio --> db
  portfolio --> quotes
  quotes --> db
  quotes --> brapi & yahoo & coingecko & cvm & awesome
  auvpApi --> auvp
  features -- "Sugerir pela AUVP (questionário)" --> auvp
  auvp -- "sessões criptografadas" --> db
  auvp --> auvpExt
  login -- "grava sessões" --> db
```

Como uma tela funciona: a página (Server Component) chama as `queries` da feature → `loadPortfolio()` junta banco e cotações → `src/domain` calcula, sem I/O → a página renderiza. Escritas passam por server actions que validam com zod, exigem login (`requireUser`) e chamam `revalidatePath`.

## Estrutura

```
src/
  app/(app)/        rotas com login (layout com navegação); URLs em português
  app/login/        tela de login
  auth.ts, proxy.ts Auth.js + proteção de rotas (proxy é o middleware do Next 16)
  components/ui/    shadcn/ui
  db/               schema, cliente e seed (Drizzle)
  domain/           regras puras (types, score, allocation, contribution, fixed-income, auvp-answers)
  features/<área>/  actions, queries e componentes de cada tela
  server/           código só de servidor (auth, cotações, AUVP, carregador da carteira)
e2e/                Playwright
drizzle/            migrações
docs/               guia de deploy e notas da integração com a AUVP
```

O código é em inglês (identificadores, banco, comentários, testes). Só o que o usuário vê fica em português: textos de tela, URLs e dados.

## Como contribuir

Issues e PRs são bem-vindos. Leia antes o [CONTRIBUTING.pt-BR.md](CONTRIBUTING.pt-BR.md), e o [SECURITY.md](SECURITY.md) antes de postar qualquer coisa que envolva sessões da AUVP ou segredos.

## Licença

[MIT](LICENSE)
