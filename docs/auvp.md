# Integração AUVP (somente leitura)

O servidor do app lê dados dos produtos da AUVP usando **a sua sessão** de assinante (#19).
O protocolo foi observado no projeto da comunidade [rod-moraes/mcp-auvp](https://github.com/rod-moraes/mcp-auvp), que não é oficial da AUVP.
Ele não tem licença, então o código aqui é próprio.

| Módulo     | Código       | API                               | Autenticação                              |
| ---------- | ------------ | --------------------------------- | ----------------------------------------- |
| Finanças   | `finance`    | `financas-api.auvp.com.br`        | Bearer (cookie `accessToken`)             |
| Analítica  | `analytics`  | `analitica.auvp.com.br`           | Cookie de sessão + `X-XSRF-TOKEN`         |
| Comunidade | `community`  | `comunidade.auvp.com.br`          | Cookie IPS                                |
| Carteira   | `portfolio`  | `ferramentas-backend.auvp.com.br` | Bearer (`localStorage["auvp-web@token"]`) |
| Dicionário | `dictionary` | `worker.auvp.com.br`              | Público                                   |

Só leitura: `GET` em todos os módulos, mais `POST /api/bff` da Analítica, que só agrega dados. Qualquer outra escrita é recusada com 405.

## Setup (uma vez)

1. Gere a chave e coloque **a mesma** no `.env` local e nas variáveis da Vercel:
   ```bash
   openssl rand -base64 32
   ```
   `AUVP_SECRET_KEY=<a chave>`
2. Aplique a migração (`npm run db:migrate`). A Vercel aplica sozinha no deploy.
3. No `.env` local, `DATABASE_URL` deve apontar para o **mesmo banco do app** (Neon) para que o servidor veja as sessões.
4. O login usa o Chromium do Playwright: `npx playwright install chromium`, se ainda não tiver.

## Login e renovação

```bash
npm run auvp:login
```

- Abre um Chromium com perfil próprio (`~/.carteira-auvp/auvp-profile`, ou `AUVP_PROFILE_DIR`).
- Visita Finanças, Analítica, Comunidade e Carteira, nessa ordem. Faça login na janela quando pedido; o SSO costuma valer para todos.
- Cada sessão capturada é criptografada (AES-256-GCM) e gravada na tabela `auvp_credentials`.
- Para logar só alguns módulos: `npm run auvp:login -- analytics portfolio`.

Quando uma sessão expira, ou a AUVP responde 401/403, as rotas devolvem 409 com `"error": "expired"`. Rode o comando de novo. Com o perfil salvo, geralmente não é preciso digitar a senha.

As sessões dão acesso à sua conta AUVP: não as copie para logs nem para o repositório. Para revogar, faça logout no site da AUVP ou apague as linhas de `auvp_credentials`.

## Rotas do app (exigem login no app)

| Rota                                                 | O que faz                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| `GET /api/auvp/status`                               | Por módulo: conectado, expirado, `expiresAt`, `updatedAt`                     |
| `GET /api/auvp/{module}/{caminho}?query`             | Repassa para a API do módulo. Ex.: `/api/auvp/analytics/api/codes?code=WEGE3` |
| `POST /api/auvp/analytics/api/bff?key=home-rankings` | Única chamada POST permitida                                                  |

Erros: `404 unknown_module`, `409 not_connected`/`expired` (rode `npm run auvp:login`), `405 read_only`, `400 bad_path`, `502 http` (com `upstreamStatus`/`upstreamBody`), `502 network`, `504 timeout`.
Sem sessão do app, o `proxy.ts` redireciona para `/login`.

No servidor, use o cliente direto:

```ts
import { auvp } from "@/server/auvp";

const wege = await auvp().get("analytics", "/api/codes", { code: "WEGE3" });
```

## Rotas conhecidas da Analítica

Do catálogo do mcp-auvp. Os formatos de `/api/codes`, `/api/balance`, `/api/dividends`, `/api/fii-summary` e `/api/dres` foram confirmados com a sessão real no #26 (parâmetros obrigatórios e exemplos em [auvp-import.md](auvp-import.md#chamadas-confirmadas-sessão-real-2026-11-03)). Os outros ainda não.

Com `E2E=true` (só nos testes), `auvp()` responde a Analítica com as fixtures de `src/server/auvp/fixtures/` (`fake.ts`), sem rede.

- Ativo: `/api/codes?code=`, `/api/balance?codes=&indicators=&period=`, `/api/dres`, `/api/dividends?code=&period=5Y`, `/api/share-holders?ticker=`, `/api/fii-summary/:ticker`, `/api/quotes/:ticker?period=`
- Mercado: `/api/currency-quote?currency=USD`, `/api/rate/list-with-last-value`, `/api/index/list-with-last-quote`
- Rankings (payload RSC, não JSON): `/rankings/{acoes|stocks}/{roe|cagr_receita_5_anos|divida_liquida_ebitda|…}`
- Páginas: `/acoes/:ticker`, `/fiis/:ticker`, `/stocks/:ticker`, `/ativos/:ticker`

## Rotas conhecidas da Carteira (ferramentas.auvp) — spike #41

Rotas lidas no bundle JS público de `ferramentas.auvp.com.br` e formatos confirmados com a sessão real em 2026-11-16. O site chama `ferramentas-backend.auvp.com.br` com `Authorization: Bearer <localStorage["auvp-web@token"]>`.
Para ver a forma de uma resposta sem expor valores: `npx tsx scripts/auvp-shape.ts portfolio /auth/me --enum type,diagram,criterias` (no Git Bash, prefixe `MSYS_NO_PATHCONV=1`).
Fixtures anonimizadas em `src/server/auvp/fixtures/portfolio-*.json`.

| Rota (`GET`)                       | O que devolve                                                                                                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/auth/me`                         | O documento do usuário inteiro. A tela da Carteira lê tudo daqui: `assets`, `diagramQuestions`, `investimentGoals`, `preferences`. Também traz e-mail, nome, `costs`, `incomes` e `assetsLiabilities` (orçamento doméstico), que o app **não deve guardar**. |
| `/assets/sugestions?type=&search=` | Busca no catálogo da AUVP: `[{ _id, name, type, value, ForceStrength? }]`. `name` é o ticker e `value` é o preço atual.                                                                                                                                      |
| `/assets/:assetId/force-strength`  | `{ strength }`: a nota que a AUVP atribui ao ativo ("nota forçada").                                                                                                                                                                                         |
| `/config/dollar-quote`             | Cotação do dólar usada pela tela                                                                                                                                                                                                                             |
| `/users/classification`            | Perfil de investidor (`classificacao`). Não interessa ao app.                                                                                                                                                                                                |

O site também escreve (`POST`/`PATCH`/`DELETE` em `users/assets…`, `wallets/diagrams…`, `users/costs…`, `users/:id`) e calcula a própria sugestão de aporte com `POST users/suggestions`. O cliente do app recusa qualquer método que não seja `GET`, então nada disso é chamado.

### `/auth/me` → `assets[]`

| Campo                    | Tipo            | Significado                                                                                                                       |
| ------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `_id`                    | objectId        | Id da posição, por usuário                                                                                                        |
| `type`                   | string          | `acoes_nacionais`, `acoes_internacionais`, `fundos_imobiliarios`, `reits`, `rendafixa`, `rendafixa_internacional`, `criptomoedas` |
| `name`                   | string          | O ticker (`WEGE3`, `VOO`, `BTC`). Na renda fixa, o nome livre do título                                                           |
| `assetId`                | objectId?       | Item do catálogo (`/assets/sugestions`). Não existe na renda fixa                                                                 |
| `amount`                 | number          | Quantidade. Fracionária em cripto, ações EUA e REITs                                                                              |
| `value`                  | number          | **Valor atual em BRL** (quantidade × preço, já convertido do dólar). Na renda fixa, o valor digitado                              |
| `strength`               | number \| null  | A nota. Com respostas, é **sim − não** (igual ao `evaluateScore`). Sem respostas, é a nota digitada (0–10) ou a forçada           |
| `diagramResponses`       | objectId[]?     | Os `_id` das perguntas respondidas com **sim**                                                                                    |
| `alocation`              | string?         | Renda fixa: onde o título está ("Alocado em")                                                                                     |
| `updatedAt`, `updatedBy` | date?, objectId | Última edição                                                                                                                     |

Não há **preço médio** nem histórico de compras: o botão "Comprar" do site só soma na quantidade.

### `/auth/me` → `diagramQuestions[]` e `investimentGoals[]`

- Pergunta: `{ _id, question, criterias, diagram }`. `diagram` é `diagrama-do-cerrado` (ações BR e EUA) ou `investimentos-imobiliarios` (FIIs e REITs). Cada usuário edita as suas, então os `_id` são por usuário e a ordem é a do array.
- `criterias` das ações usa os mesmos rótulos do app (#26): `ROE`, `CAGR`, `DIVIDENDOS`, `TAMANHO`, `POUCO ENDIVIDADA`, `GOVERNANÇA`, `INDEPENDÊNCIA`, `PERENIDADE`, `TECNOLOGIA E PESQUISA`, `TEMPO DE MERCADO`, `VANTAGENS COMPETITIVAS`.
- `criterias` dos FIIs vem **vazio**. O site preenche na tela comparando o texto da pergunta com uma lista padrão embutida no bundle. A importação precisa de outra regra (por ordem, ou pedindo ao usuário).
- A ferramenta não distingue "não" de "não respondida": pergunta fora de `diagramResponses` conta como não. Um ativo sem `diagramResponses` não tem respostas.
- Metas: `investimentGoals[]` = `{ type, value }`, em % por tipo de ativo, somando 100.

### Sessão e tickers

- O token é um JWT de **7 dias** (o `auvp:login` lê o `exp` sem registrar o token). Não há refresh: com 401 o site desloga, e o app marca a sessão como `expired`.
- `name` casa com `assets.ticker` por igualdade exata, sem sufixo `.SA`, nas ações BR, ações EUA, FIIs e cripto (`BTC`). A renda fixa não tem ticker: o nome é livre e não casa com nada.

## Logos dos ativos (público, sem sessão)

Conferido no navegador em 2026-11-03 (#25). As páginas da Analítica usam `GET /api/cdn/images/assets/{TICKER}.svg`, que **não exige sessão** e redireciona para a imagem:

| Tipo                      | Exemplo                    | Destino                                                        |
| ------------------------- | -------------------------- | -------------------------------------------------------------- |
| Ação BR                   | `WEGE3.svg`                | `cdn.asupernova.com.br/stocks/icons/WEGE3.svg` (SVG 56px)      |
| ETF BR                    | `BOVA11.svg`, `IVVB11.svg` | `cdn.asupernova.com.br/stocks/icons/{T}.svg`                   |
| FII                       | `HGLG11.svg`, `MXRF11.svg` | ícone do setor, ex. `/sectors/logistica.svg` (SVG 128px)       |
| ETF EUA                   | `VOO.svg`                  | `cdn.asupernova.com.br/stocks/icons/ARCX-VOO.svg`              |
| Stock / REIT              | `AAPL.svg`, `O.svg`        | `cdn.asupernova.com.br/stocks/icons/NAS-AAPL.svg`, `NYS-O.svg` |
| BDR, cripto, desconhecido | `AAPL34.svg`, `BTC.svg`    | `…/placeholder`, PNG genérico 240×240 (status 200)             |

O app monta a URL com `assetLogoUrl()` (`src/lib/asset-logo.ts`), sem chamar a AUVP no servidor. O navegador baixa a imagem direto. `AssetLogo` trata o placeholder de 240px como "sem logo" e mostra as iniciais. Cripto usa as imagens do CoinGecko, com uma lista fixa por id. Com `QUOTES_PROVIDER=fake` (e2e) não há URL, e só aparecem as iniciais.
