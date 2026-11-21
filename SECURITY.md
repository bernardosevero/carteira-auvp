# Security

[Português abaixo](#segurança)

## Reporting a vulnerability or a leak

Report privately through **[GitHub's private vulnerability reporting](https://github.com/bernardosevero/carteira-auvp/security/advisories/new)** (Security → Report a vulnerability). Don't open a public issue. You'll get an answer within a few days.

Report it if you find:

- a way to read or change another instance's data, or to sign in without being in `ALLOWED_EMAILS`;
- a way for the app to **write** to AUVP (the integration must stay read only), or to expose a stored AUVP session;
- secrets or personal data committed to this repository, in an issue, a PR or a CI log.

## If you leaked a secret

Act first, then report:

| Leaked                        | Do this now                                                                                                                                                                                |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| AUVP session, cookie or token | Sign out on the AUVP site and change your AUVP password (a token can stay valid for up to 7 days otherwise), then delete the rows of `auvp_credentials` and run `npm run auvp:login` again |
| `AUVP_SECRET_KEY`             | Generate a new key, set it in `.env` and on Vercel, delete `auvp_credentials` and sign in again                                                                                            |
| `AUTH_SECRET`                 | Generate a new one (`npx auth secret`) and redeploy: every app session ends                                                                                                                |
| `AUTH_GITHUB_SECRET`          | Generate a new client secret in the GitHub OAuth App and update Vercel                                                                                                                     |
| Database URL or password      | Reset the password in Neon and update Vercel and your `.env`                                                                                                                               |
| `BRAPI_TOKEN`                 | Revoke it on brapi and create another                                                                                                                                                      |

Deleting a comment or a commit is not enough: assume anything public for even a minute was copied.

## Never paste in issues, PRs or logs

- AUVP sessions, cookies, `localStorage` tokens or the output of `npm run auvp:login`;
- any value from `.env`, connection strings, OAuth secrets;
- your real portfolio (quantities, prices, values), e-mails;
- AUVP content that isn't public, like the guiding question texts. Use the made-up example questions from the seed.

To share the shape of an AUVP response without its values, use `scripts/auvp-shape.ts` (see [docs/auvp.md](docs/auvp.md)).

---

## Segurança

### Como reportar uma vulnerabilidade ou um vazamento

Reporte em privado pelo **[relato privado de vulnerabilidades do GitHub](https://github.com/bernardosevero/carteira-auvp/security/advisories/new)** (Security → Report a vulnerability). Não abra uma issue pública. Você recebe uma resposta em poucos dias.

Reporte se encontrar:

- um jeito de ler ou mudar dados de outra instância, ou de entrar sem estar em `ALLOWED_EMAILS`;
- um jeito de o app **escrever** na AUVP (a integração tem que continuar só leitura), ou de expor uma sessão da AUVP guardada;
- segredos ou dados pessoais neste repositório, numa issue, num PR ou num log do CI.

### Se você vazou um segredo

Aja primeiro e reporte depois:

| O que vazou                     | Faça agora                                                                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sessão, cookie ou token da AUVP | Saia da conta no site da AUVP e troque a senha da AUVP (senão um token pode continuar válido por até 7 dias), apague as linhas de `auvp_credentials` e rode `npm run auvp:login` de novo |
| `AUVP_SECRET_KEY`               | Gere uma chave nova, coloque no `.env` e na Vercel, apague `auvp_credentials` e entre de novo                                                                                            |
| `AUTH_SECRET`                   | Gere outro (`npx auth secret`) e faça o deploy: todas as sessões do app acabam                                                                                                           |
| `AUTH_GITHUB_SECRET`            | Gere um client secret novo no OAuth App do GitHub e atualize a Vercel                                                                                                                    |
| URL ou senha do banco           | Troque a senha no Neon e atualize a Vercel e o seu `.env`                                                                                                                                |
| `BRAPI_TOKEN`                   | Revogue na brapi e crie outro                                                                                                                                                            |

Apagar um comentário ou um commit não basta: considere copiado tudo o que ficou público, mesmo por um minuto.

### Nunca cole em issues, PRs ou logs

- sessões, cookies, tokens do `localStorage` da AUVP ou a saída do `npm run auvp:login`;
- qualquer valor do `.env`, connection strings, segredos do OAuth;
- a sua carteira real (quantidades, preços, valores), e-mails;
- conteúdo não público da AUVP, como os textos das perguntas-guia. Use as perguntas de exemplo do seed.

Para mostrar a forma de uma resposta da AUVP sem os valores, use o `scripts/auvp-shape.ts` (veja [docs/auvp.md](docs/auvp.md)).
