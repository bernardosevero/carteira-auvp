# Importar dados da AUVP Analítica — avaliação (spike #18 §8)

Objetivo: preencher automaticamente, a partir da assinatura premium do próprio usuário, os dados que hoje são digitados à mão: respostas do questionário (ROE, CAGR, dívida líquida/EBITDA, dividendos, tempo de mercado…), `importedScore` e `sector`.

Escopo: **uso pessoal da própria assinatura**, um usuário, poucas dezenas de ativos.

## Implementado (#26): respostas sugeridas

A opção (b) foi implementada só para as **respostas do questionário**. `importedScore` e `sector` continuam manuais.

- **Telas:** em `/questionario/[assetId]`, o botão "Sugerir pela AUVP" abre uma prévia por pergunta (sugestão + evidência). Em `/questionario`, o botão "Sugerir para todos os incompletos" faz o mesmo para os ativos da aba com respostas faltando. Nada é gravado antes de "Gravar N respostas".
- **Respostas manuais:** uma pergunta sem resposta já vem marcada. Uma pergunta já respondida com outro valor vem **desmarcada** e só muda se o usuário marcar a linha. Uma resposta igual à sugerida aparece como "igual à resposta atual".
- **Código:**
  - `src/server/auvp/analytics.ts` faz as chamadas e normaliza as respostas (zod).
  - `src/domain/auvp-answers.ts` (`suggestAnswers`) aplica as regras puras.
  - `src/features/questionnaire/` tem as server actions `previewAuvpSuggestions`, `previewAuvpSuggestionsForIncomplete` e `applyAuvpAnswers`, e a prévia (`auvp-suggest-dialog.tsx`).
- **Erros** viram toast em pt-BR: sessão expirada, não conectada (as duas com "Rode `npm run auvp:login`"), timeout, rede, status do upstream e formato inesperado (`AuvpError("unexpected")`). No lote, sessão inválida para tudo; os outros erros viram uma nota no ativo.
- **e2e:** com `E2E=true`, o cliente usa `fakeAnalyticsFetch` (`src/server/auvp/fake.ts`), que responde com as fixtures reais, nunca com a rede. A checagem de sessão continua real, contra o banco de teste, cifrada com uma chave fixa de e2e.

### Chamadas confirmadas (sessão real, 2026-11-03)

Fixtures de WEGE3 e HGLG11 em `src/server/auvp/fixtures/`, sem cookies nem dados da conta.

| Chamada                                                           | Resposta                                                                                                                                                                                                    |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/codes?code=WEGE3`                                       | `{ symbol, name, fullName, sector, isFund }`. Ticker desconhecido: **200** com `{ status: 404, body: { message } }`                                                                                         |
| `GET /api/balance?codes=WEGE3&indicators=roe,…&from=2021&to=2026` | `{ WEGE3: { "2021": { roe: "26.36", … }, …, "2026": {…} } }`: strings, `"---"` quando não há valor; o ano corrente = últimos 12 meses. Sem `from`/`to` vem só o ano corrente; `period=5Y` ou `ANUAL` dá 500 |
| `GET /api/dividends?code=WEGE3&period=5Y&aggregate=ANUAL`         | `{ data: [{ date: "2021", dividend, dy }, …, { date: "Últ. 12M" }], dividends: [{ last_date_prior, payment_date, value, type, … }], lastDividend }`. Sem `aggregate`: 400                                   |
| `GET /api/fii-summary/HGLG11`                                     | Resumos (IA) dos relatórios gerenciais: `{ items: [{ label, deliveryDate, urlView, fullContent }], isPremium }`. Sem métricas: **não usado**                                                                |
| `GET /api/dres?asset=WEGE3&dre=receita_liquida&period=ANUAL`      | Série trimestral e anual misturada (`start_date`/`end_date`/`value`). **Não usado**: o CAGR 5 anos já vem pronto em `/api/balance`                                                                          |

Indicadores de `/api/balance` lidos: `roe`, `divida_liquida_ebitda`, `valor_mercado`, `cagr_receita_5_anos`, `cagr_lucro_liquido_5_anos`, `p_vp`. Também existem `dividend_yield`, `vacancia_fisica` e `vacancia_financeira` (FIIs). Não existem (vêm `"---"`): fundação, controle estatal e média do setor.

### Critério → campo → regra

O limiar de cada regra é **o primeiro número do texto da pergunta** (`thresholdFrom`). Editar "maior que 5%" para "maior que 10%" muda a regra; o padrão vale quando o texto não tem número. O critério é comparado ignorando caixa e acentos, dentro do questionário certo. Com menos de 3 anos de dados (ROE, dívida), não há sugestão.

| Questionário | Critério         | Campo                                                                               | Regra "sim"                                                              | Limiar (texto do seed)        |
| ------------ | ---------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ----------------------------- |
| Ações        | ROE              | `/api/balance` `roe`, últimos 5 anos                                                | ROE > limiar em ≥ 80% dos anos (4 de 5)                                  | 5 ("acima de 5%")             |
| Ações        | CAGR             | `/api/balance` `cagr_receita_5_anos`, `cagr_lucro_liquido_5_anos`, ano mais recente | receita **ou** lucro > limiar                                            | 5 ("mais de 5% ao ano")       |
| Ações        | DIVIDENDOS       | `/api/dividends` `data` (anos completos), últimos 5                                 | pagou proventos em ≥ limiar anos                                         | 4 (padrão; texto sem número)  |
| Ações        | TAMANHO          | `/api/balance` `valor_mercado`, ano mais recente                                    | valor de mercado ≥ R$ limiar bi                                          | 10 (padrão; texto sem número) |
| Ações        | POUCO ENDIVIDADA | `/api/balance` `divida_liquida_ebitda`, últimos 5 anos                              | máxima < limiar em todos os anos                                         | 2 ("abaixo de 2")             |
| FIIs         | P/VP             | `/api/balance` `p_vp`, ano mais recente                                             | P/VP < limiar                                                            | 1 ("abaixo de 1")             |
| FIIs         | Dividendos       | `/api/dividends` `dividends[].last_date_prior` (meses com data-com)                 | rendimentos em ≥ 10 meses em cada um dos últimos _limiar_ anos completos | 4 ("há mais de 4 anos")       |

**Sem sugestão** (ficam manuais):

- Subjetivas: TECNOLOGIA E PESQUISA, VANTAGENS COMPETITIVAS, GOVERNANÇA, Localização e Propriedades.
- Sem dado na Analítica:
  - TEMPO DE MERCADO: a Analítica não tem a data de fundação.
  - INDEPENDÊNCIA: não tem o controle estatal.
  - PERENIDADE: exigiria uma tabela de setores própria.
  - Dependência: há vacância, mas não o número de imóveis e inquilinos.
  - Setor: não há a média de yield do segmento.

Com a sessão real, WEGE3 recebe 5 sugestões (todas "sim") e HGLG11 recebe 2 (P/VP 0,89 e rendimentos mensais 2022–2025).

> O que segue é a avaliação original do spike (#18 §8), mantida como referência.

## O que existe hoje

- A Analítica é uma SPA que consome uma API interna (não documentada nem oficial) autenticada pela sessão do usuário logado (SSO `sso.auvp.com.br`, realm AUVP, cookie de sessão).
- O projeto da comunidade [rod-moraes/mcp-auvp](https://github.com/rod-moraes/mcp-auvp) (não oficial) já mapeou os endpoints principais:

| Endpoint                            | Conteúdo                                                          |
| ----------------------------------- | ----------------------------------------------------------------- |
| `GET /api/codes?code=`              | Dados cadastrais do ativo (nome, tipo, setor/segmento, nota AUVP) |
| `GET /api/balance`                  | Balanço e indicadores (ROE, dívida líquida, EBITDA…)              |
| `GET /api/dres`                     | DREs (receita e lucro por ano → CAGR)                             |
| `GET /api/dividends`                | Histórico de proventos                                            |
| `GET /api/fii-summary/:ticker`      | Resumo do FII (P/VP, dividend yield, vacância, inquilinos…)       |
| `GET /api/sectors`, `/api/segments` | Tabelas de setor/segmento                                         |
| `GET /api/quotes/:ticker`           | Cotação                                                           |
| `GET /api/codes/ranked-by-rating`   | Ranking pela nota                                                 |

- As páginas públicas de detalhe (`/acoes/{T}`, `/fiis/{T}`, `/etfs/{T}`, `/reits/{T}`, `/stocks/{T}`) abrem sem login e já são linkadas em cada ativo (§6). O conteúdo premium (indicadores completos, nota) exige a sessão.
- **A parte difícil já existe (#19):** `src/server/auvp/` é um cliente só leitura que usa as sessões capturadas por `npm run auvp:login`, guardadas criptografadas (AES-256-GCM) em `auvp_credentials`, e já trata expiração (401/403 → sessão rejeitada, `409 expired`). Ver [docs/auvp.md](auvp.md). A importação só precisa chamar `auvp().get("analytics", …)`.

> No spike, os nomes dos campos não tinham sido conferidos. Os formatos foram confirmados no #26: veja "Chamadas confirmadas" acima.

## Opções

### (a) mcp-auvp direto no Claude Code, sob demanda

O usuário instala o MCP localmente, faz login pelo navegador e pede "responda o questionário de WEGE3"; o agente consulta a API e grava as respostas pelo app (ou gera um JSON para importar).

- **Prós:** zero código no app; nada de credencial no servidor; as perguntas subjetivas ("boa gestão?", "líder no setor?") ganham uma análise em linguagem natural em vez de uma regra fixa.
- **Contras:** manual (uma sessão por vez), depende de um projeto de terceiros, não atualiza sozinho, resultado não é reprodutível.

### (b) O app importa pelo cliente `src/server/auvp/`

O servidor chama a Analítica pelo cliente existente (`auvp().get(...)`) e converte as respostas em respostas do questionário, `importedScore` e `sector`.

- **Prós:** um clique ("Importar da AUVP") ou cron; determinístico e testável (regras puras em `src/domain/`); autenticação e expiração já resolvidas.
- **Contras:** a sessão expira (rodar `npm run auvp:login` de novo); API interna pode mudar sem aviso; perguntas subjetivas precisam continuar manuais.

### (c) Misto

(b) para o que é objetivo e numérico; (a) ou resposta manual para o subjetivo. A nota importada continua como fallback enquanto o questionário estiver incompleto (regra atual de `evaluateScore`).

## Autenticação sem guardar senha

Já resolvida pelo #19 ([docs/auvp.md](auvp.md)); a importação só reaproveita:

- A senha nunca passa pelo app: `npm run auvp:login` abre o navegador, o usuário loga no SSO e só as sessões são gravadas, criptografadas com `AUVP_SECRET_KEY`.
- **Expiração:** `AuvpError` com código `expired`/`not_connected` → a importação para sem gravar nada e a tela mostra "Sessão da AUVP expirou: rode `npm run auvp:login`". `GET /api/auvp/status` já expõe `expiresAt` para um aviso prévio.
- Conferir os termos de uso da assinatura antes de automatizar; o uso previsto é leitura dos dados da própria conta, com volume de um usuário humano.

## Mapeamento → questionário

Regras propostas (os limiares vêm do texto de cada pergunta; campos a confirmar com as fixtures):

### Ações (`stocks`)

| Critério               | Fonte                               | Regra "sim"                                                    | Automático?              |
| ---------------------- | ----------------------------------- | -------------------------------------------------------------- | ------------------------ |
| ROE                    | `/api/balance` (ROE anual)          | ROE > 5% na maioria dos últimos 5 anos                         | Sim                      |
| CAGR                   | `/api/dres` (receita e lucro)       | CAGR 5 anos de receita **ou** lucro > 5%                       | Sim                      |
| DIVIDENDOS             | `/api/dividends`                    | Pagou proventos em ≥ 4 dos últimos 5 anos                      | Sim                      |
| TECNOLOGIA E PESQUISA  | —                                   | Subjetivo (setor obsoleto = não)                               | Não                      |
| TEMPO DE MERCADO       | `/api/codes` (fundação), se existir | Fundada há > 30 anos                                           | Talvez (fallback manual) |
| VANTAGENS COMPETITIVAS | —                                   | Subjetivo (líder do setor)                                     | Não                      |
| PERENIDADE             | `sector`                            | Tabela própria de setores centenários                          | Semi (tabela no app)     |
| TAMANHO                | `/api/codes` (valor de mercado)     | Valor de mercado acima de um corte de blue chip (ex. R$ 10 bi) | Sim                      |
| GOVERNANÇA             | —                                   | Subjetivo (qualidade da gestão)                                | Não                      |
| INDEPENDÊNCIA          | `/api/codes` (controle)             | Sem controle estatal                                           | Parcial                  |
| POUCO ENDIVIDADA       | `/api/balance`                      | Dív. líquida/EBITDA < 2 nos últimos 5 anos                     | Sim                      |

### FIIs (`real_estate`)

| Critério     | Fonte                                   | Regra "sim"                                   | Automático?           |
| ------------ | --------------------------------------- | --------------------------------------------- | --------------------- |
| Localização  | —                                       | Subjetivo                                     | Não                   |
| Propriedades | —                                       | Subjetivo                                     | Não                   |
| P/VP         | `/api/fii-summary`                      | P/VP < 1 (> 1,5 sinaliza descarte)            | Sim                   |
| Dividendos   | `/api/dividends`                        | Distribuição mensal consistente há > 4 anos   | Sim                   |
| Dependência  | `/api/fii-summary` (imóveis/inquilinos) | Mais de um imóvel e de um inquilino relevante | Parcial               |
| Setor        | `/api/fii-summary` + média do segmento  | Yield ≥ média do segmento                     | Sim (média calculada) |

### Outros campos

- `importedScore` ← nota AUVP de `/api/codes` (sobrescreve só se o usuário pedir; hoje ela é a "nota não verificada").
- `sector` ← setor/segmento de `/api/codes` traduzido pelas tabelas `/api/sectors` e `/api/segments`; só preenche se vazio, para não apagar ajustes manuais (ex. "Holding/Bancos").
- `exposure` (internacional) não vem da AUVP: continua manual.

Com isso, ~6 de 11 perguntas de ações e ~4 de 6 de FIIs saem automáticas; o restante continua no formulário. Respostas importadas devem ser marcadas (`source = "auvp"` em uma coluna nova de `answers`) para a tela distinguir "importada" de "respondida".

## Arquitetura proposta (opção c)

```
src/server/auvp/              (já existe, #19) cliente só leitura, sessões criptografadas, AuvpError (expired | not_connected | http | timeout…)
src/server/auvp-import.ts     orquestra: auvp().get → valida (zod) → mapeia → grava (transação), 1 req/s, só ativos de classes questionário
src/domain/auvp-mapping.ts    regras puras (resposta da API → respostas/nota/setor), testadas com fixtures reais
src/features/questionnaire/   botão "Importar da AUVP" (por ativo e "todos pendentes") + prévia antes de gravar
```

- **Gatilho:** botão primeiro. Cron (Vercel Cron, semanal) só depois que a expiração estiver bem tratada; balanços mudam por trimestre, não por dia.
- **Cache:** guardar a resposta bruta por ativo com `fetchedAt` (tabela `auvp_snapshots` ou cache de runtime) por 7 dias; reimportar só o que venceu.
- **Rate limit:** serial, ~1 requisição/s, ~4 endpoints por ativo → ~40 ativos em ~3 min; no botão "todos", processar em lote com progresso.
- **Falhas:** nunca grava parcialmente um ativo; resumo final "12 importados, 2 sem dados, 1 erro"; resposta com formato inesperado → `changed` (validação com zod), sem quebrar o resto.
- **Prévia:** mostrar o diff (respostas atuais × sugeridas) e o usuário confirma; o questionário continua sendo a fonte da verdade.

## Esforço estimado

| Etapa                                                            | Esforço           |
| ---------------------------------------------------------------- | ----------------- |
| Capturar fixtures reais e validar campos (zod)                   | 0,5 dia           |
| Orquestração sobre o cliente existente (lote, rate limit, erros) | 0,5 dia           |
| Regras de mapeamento + testes                                    | 1–1,5 dia         |
| UI de importação com prévia                                      | 1 dia             |
| Migração (`answers.source`, snapshots) e e2e com fixtures        | 0,5–1 dia         |
| **Total**                                                        | **~3,5–4,5 dias** |

## Alternativas públicas (se a API mudar ou sumir)

- **brapi** (já usada nas cotações): fundamentos básicos e dividendos de ações BR no plano pago.
- **CVM / dados abertos** (`dados.cvm.gov.br`): DFP/ITR com balanços e DREs de todas as companhias abertas → ROE, CAGR, dívida/EBITDA calculados no app. Gratuito e estável, mas exige ETL.
- **B3** (informes de FIIs) e **Fundos.NET**: P/VP, dividendos e informes mensais de FIIs.
- **Status Invest / Fundamentus**: sem API oficial (scraping frágil), não recomendado.

## Recomendação

1. **Próxima issue:** opção (c) sobre o cliente do #19, começando pelos critérios numéricos de maior valor (ROE, CAGR, dividendos, dívida/EBITDA, P/VP) e pelo `sector`, com botão + prévia e fixtures reais nos testes. O primeiro passo é rodar `npm run auvp:login` e salvar uma resposta real de cada endpoint (sem dados da conta) como fixture.
2. **Enquanto isso, e para o subjetivo:** opção (a), o mcp-auvp no Claude Code para responder os ativos com nota "não verificada".
3. Cron só depois que a renovação da sessão (`npm run auvp:login`) se mostrar estável.
4. Manter CVM/dados abertos como plano B para ações BR caso a API interna mude.
