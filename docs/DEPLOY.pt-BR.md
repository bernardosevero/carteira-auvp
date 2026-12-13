# Deploy: Vercel + Neon + GitHub OAuth

[English](DEPLOY.md) · **Português**

Passo a passo para publicar a sua instância. As contas e os segredos são seus; nada disso é feito pelo CI.

## Como o deploy funciona

- A Vercel roda o script `vercel-build` do `package.json`: `drizzle-kit migrate && next build`. As migrações de `drizzle/` são aplicadas **antes** do build, em todo deploy (produção e preview).
- Para migrar, o script usa `DATABASE_URL_UNPOOLED` (conexão direta do Neon, criada pela integração) quando ela existe; senão, `DATABASE_URL`.
- Em execução, o app usa `DATABASE_URL` (conexão com pooling do Neon).
- O seed **não** roda no deploy. Ele apaga e recria tudo; rode-o à mão uma vez, se quiser a carteira de demonstração (veja abaixo).

## 1. Projeto na Vercel

1. Em <https://vercel.com/new>, importe o seu repositório (o seu fork deste template).
2. Framework: **Next.js** (detectado). Não mude o build command: a Vercel usa o `vercel-build` sozinha.
3. Ainda não faça o deploy (ou deixe falhar): faltam o banco e as variáveis.

## 2. Banco no Neon (pela integração da Vercel)

1. No projeto da Vercel: **Storage → Create Database → Neon** (ou **Integrations → Neon**).
2. Ligue o banco aos ambientes **Production** e **Preview**. A integração cria `DATABASE_URL`, `DATABASE_URL_UNPOOLED` e outras variáveis `PG*`.
3. No console do Neon, crie um branch `dev` a partir do `main` para desenvolvimento local e use a connection string dele no seu `.env` (com `?sslmode=require`).

## 3. OAuth App do GitHub

1. GitHub → **Settings → Developer settings → OAuth Apps → New OAuth App**.
2. Preencha:
   - Application name: `Carteira`
   - Homepage URL: `https://<seu-domínio>.vercel.app`
   - Redirect URIs (botão **Add redirect URI**; sem _wildcard matching_):
     - `https://<seu-domínio>.vercel.app/api/auth/callback/github`
     - `http://localhost:3000/api/auth/callback/github` (desenvolvimento local)
3. Guarde o _Client ID_ e gere um _Client secret_ (ele só aparece uma vez).

O mesmo app serve para produção e localhost: um OAuth App aceita até 10 redirect URIs.

> Previews da Vercel têm uma URL diferente a cada deploy e não estão entre as redirect URIs, então o login com GitHub só funciona no domínio de produção (e no localhost).

## 4. Variáveis de ambiente na Vercel

Em **Settings → Environment Variables** (Production; Preview também, se quiser usar previews):

| Variável             | Valor                                                                   |
| -------------------- | ----------------------------------------------------------------------- |
| `AUTH_SECRET`        | gere com `npx auth secret` (um valor por ambiente)                      |
| `AUTH_GITHUB_ID`     | Client ID do passo 3                                                    |
| `AUTH_GITHUB_SECRET` | Client secret do passo 3                                                |
| `ALLOWED_EMAILS`     | e-mail(s) principal(is) da(s) conta(s) do GitHub, separados por vírgula |
| `BRAPI_TOKEN`        | token da [brapi](https://brapi.dev/dashboard)                           |
| `AUVP_SECRET_KEY`    | só se você conectar a AUVP: veja [auvp.md](auvp.md#setup) (em inglês)   |

**Não** defina `E2E` nem `QUOTES_PROVIDER` em produção: `E2E=true` liga o login de teste sem senha, e `QUOTES_PROVIDER=fake` troca as cotações reais por preços fixos.

`DATABASE_URL` e `DATABASE_URL_UNPOOLED` já vêm da integração do Neon.

## 5. Primeiro deploy

1. **Deployments → Redeploy** (ou faça push na `main`).
2. No log do build, confira `migrations applied successfully` antes do `next build`.

## 6. Dados de demonstração em produção (opcional, uma vez)

O seed carrega a carteira de demonstração (7 classes, 17 perguntas de exemplo, 34 ativos, 6 respostas, 1 limite por tag). **Ele apaga todas as tabelas antes de inserir**: rode só num banco vazio, logo depois do primeiro deploy, e só se quiser começar pela demonstração em vez de um app vazio.

No seu computador, com a connection string **direta** de produção (`DATABASE_URL_UNPOOLED`) copiada da Vercel ou do Neon:

```bash
DATABASE_URL='postgres://…neon.tech/…?sslmode=require' npm run db:seed
```

A saída deve ser `Seed ok: 7 classes, 17 questions, 34 assets, 6 answers, 1 tag limits`. Depois, entre no app e confira os ativos em `/ativos`.

## 7. Conferência final

- [ ] O deploy da `main` publica com as migrações aplicadas (log do build).
- [ ] O login com o e-mail de `ALLOWED_EMAILS` funciona.
- [ ] O login com outra conta do GitHub é recusado ("Este e-mail não tem acesso.").
- [ ] `/` mostra o patrimônio, e "Atualizar cotações" traz preços reais.

## 8. Como atualizar a sua instância

As versões novas saem em [bernardosevero/carteira-auvp](https://github.com/bernardosevero/carteira-auvp) (veja o [CHANGELOG.md](../CHANGELOG.md)). Para trazer uma para o seu fork:

1. No GitHub, abra o seu fork e clique em **Sync fork → Update branch**. Pelo terminal: `git fetch upstream && git merge upstream/main && git push` (o `upstream` é configurado como no [CONTRIBUTING.pt-BR.md](../CONTRIBUTING.pt-BR.md#upstream-ou-fork)).
2. O push na `main` faz a Vercel publicar, e o deploy aplica as migrações novas antes do build (procure `migrations applied successfully` no log do build).
3. No seu computador: `npm install && npm run db:migrate` no branch `dev`.

As migrações só acrescentam tabelas e colunas, então os seus dados continuam lá. Se você mudou arquivos no seu fork e a sincronização der conflito, resolva o merge à mão: mantenha as suas mudanças pequenas e em commits separados para isso ser raro.

## Problemas comuns

- **"The redirect_uri is not associated with this application" no GitHub**: a redirect URI do passo 3 precisa ser idêntica ao domínio (com `https`, terminando em `/api/auth/callback/github`).
- **"Este e-mail não tem acesso." com a conta certa**: `ALLOWED_EMAILS` precisa ter o e-mail **principal** da conta do GitHub (Settings → Emails).
- **O build falha em `drizzle-kit migrate`**: confira se o banco do Neon está ligado ao ambiente do deploy (Production/Preview) e se `DATABASE_URL` existe nele.
- **Cotações da B3 com erro**: confira o `BRAPI_TOKEN`. Sem ele (ou com o limite estourado, HTTP 429) o app tenta o Yahoo Finance e, se tudo falhar, mantém o último preço.
