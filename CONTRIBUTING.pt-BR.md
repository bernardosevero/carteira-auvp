# Como contribuir

[English](CONTRIBUTING.md) · **Português**

Obrigado pela ajuda. Este app é usado por pessoas de verdade para decidir onde colocar o dinheiro, então as mudanças vêm com testes e um PR claro. Se você usa um agente de IA, aponte-o para o [AGENTS.md](AGENTS.md): ele tem as mesmas regras, mais os roteiros em `.claude/skills/`.

## Setup

Você precisa do Node 24+ e do Docker.

```bash
npm install
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run db:seed
npm run dev
```

Para os testes e2e, rode também `npx playwright install chromium`. O [README](README.pt-BR.md) explica cada variável e comando.

## Da issue ao PR

1. **Comece por uma issue.** Para um bug ou uma funcionalidade, abra uma issue com o template e espere alguém da manutenção concordar com a abordagem. Erros de digitação e pequenas correções na documentação podem ir direto para um PR.
2. **Respeite os caminhos.** Uma issue lista os caminhos que ela pode mexer. Se precisar mudar algo fora deles, avise na issue antes.
3. **Crie um branch** a partir da `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…` ou `test/…`.
4. **Implemente camada por camada**: schema → domínio → features → página → e2e. As regras de arquitetura estão no [AGENTS.md](AGENTS.md#architecture) (em inglês); a maioria é verificada pelo lint.
5. **Rode as verificações** abaixo e abra o PR com o template preenchido.

## Título do PR e squash

Os PRs entram por **squash**, então o título do PR vira o commit na `main`. Ele precisa ser um [conventional commit](https://www.conventionalcommits.org/pt-br/), e o CI confere:

```
<tipo>(<escopo>): <descrição>
```

- Tipos: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`.
- Escopos (opcionais): `domain`, `server`, `quotes`, `auvp`, `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `auth`, `seed`, `ci`.
- Descrição **em inglês**, minúscula, sem ponto final, com menos de 72 caracteres: `feat(assets): add the sector field`.

Os commits do seu branch podem ser como você preferir: só o título fica. Uma mudança que importa para quem roda uma instância (comportamento, setup, schema) precisa também de um changeset: rode `npx changeset` e faça commit do arquivo.

## Verificações obrigatórias

Todas rodam no CI e precisam passar:

```bash
npm run format:check   # Prettier (npm run format corrige)
npm run lint           # ESLint, com as regras de camadas
npm run typecheck
npm run test:coverage  # testes unitários; src/domain precisa ficar ≥ 95% de linhas e branches
npm run e2e:covers     # toda página tem um spec e2e com `// covers: /rota`
npm run e2e            # Playwright (precisa do Postgres do Docker)
```

- **Regra nova em `src/domain`?** Testes unitários, incluindo os casos de borda.
- **Tela nova ou alterada?** Um spec e2e com `// covers: /rota`, e prints no celular nos temas claro e escuro no PR.
- **Mudança no schema?** Só aditiva (colunas novas que aceitam nulo, tabelas novas), com a migração gerada por `npm run db:generate`, e o seed e os testes atualizados no mesmo PR.

Opcional: `npx lefthook install` roda o Prettier e o ESLint nos arquivos do commit antes de cada commit.

## Upstream ou fork?

Cada instância é um fork deste repositório. Decida onde a mudança fica antes de escrever:

- **No upstream (um PR aqui):** correções, funcionalidades úteis para outros clientes da AUVP, documentação, testes e ferramentas. Precisa funcionar para todo mundo, sem dados pessoais e sem conteúdo não público da AUVP.
- **Só no seu fork:** os seus dados, as configurações do seu deploy e mudanças que só fazem sentido para a sua carteira. Mantenha-as pequenas e em commits separados, para a sincronização continuar fácil.

Para trazer as mudanças do upstream para o seu fork: **Sync fork** no GitHub, ou

```bash
git remote add upstream https://github.com/bernardosevero/carteira-auvp.git   # uma vez
git fetch upstream
git merge upstream/main
npm install && npm run db:migrate
```

As migrações só acrescentam, então um fork sincronizado mantém os dados.

## Nunca poste

Issues e PRs são públicos. **Nunca** cole sessões, cookies ou tokens da AUVP, valores do `.env`, URLs de banco, os valores reais da sua carteira nem conteúdo não público da AUVP (como os textos das perguntas-guia). Veja no [SECURITY.md](SECURITY.md) como reportar um vazamento.

## Conduta

Este projeto segue o [Código de Conduta](CODE_OF_CONDUCT.md).
