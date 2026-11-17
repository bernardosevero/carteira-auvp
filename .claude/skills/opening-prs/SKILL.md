---
name: opening-prs
description: >
  Commit, push and open or update a pull request in carteira-auvp: conventional commit message,
  PR title and body shape (per-item changes, deviations, reviewer decisions, exact test counts),
  checks before pushing, and keeping the PR mergeable when main moves (merge main, resolve, re-run).
  Use when the user asks to commit, create a PR, push, or says the PR has conflicts.
---

# Opening PRs

## Before the first push

1. `git status` — stage only your work. Leave unrelated untracked files (e.g. a local `carteira/` folder) out: `git add -A -- . ':!carteira'`.
2. `npm run lint && npm run typecheck && npm test` green; e2e green if UI or DB changed.
3. Read the diff for anything that must not be public: AUVP sessions/cookies, tokens, `.env` values, personal financial data beyond the seed.
4. README Mermaid diagram updated if the architecture changed.

## Commit

```
<type>(<scope>): <description> (#N)

<why, wrapped at ~72 chars, bullet list for multi-item changes>

Co-Authored-By: <model attribution, when an agent wrote it>
```

Types `feat` · `fix` · `docs` · `chore` · `refactor` · `test`; scopes like `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `domain`, `server`, `quotes`, `auvp`, `seed`. Description lowercase, no trailing period.

## Pull request

`git push -u origin <branch>` then `gh pr create --base main --title "<conventional title>" --body-file -`. Ready for review unless the user asks for a draft.

Body sections (the repo has no template; this is the established shape):

- First line: `Closes #N.` when it completes the issue.
- **O que mudou / What changed** — one numbered item per issue item, saying what it became, with file paths.
- **Diferenças da issue / Deviations** — anything done differently from the issue, and why.
- **⚠️ Para o revisor / For the reviewer** — gaps found, decisions the owner must make, files touched outside the allowed paths.
- **Como testei / Testing** — commands with exact counts (`npm test`: 780 passed, 1 expected fail; `npm run e2e`: 35 passed), plus what was *not* tested (e.g. real AUVP).
- **Para ativar depois do merge** — env vars or manual steps, when any.
- End with the agent attribution line when an agent wrote it.

## Keeping it mergeable

- After the PR exists, push follow-up commits to the same branch; do not open a new PR.
- `gh pr view <N> --json mergeable,mergeStateStatus`. On `CONFLICTING`:
  1. `git fetch origin main && git merge origin/main`.
  2. Resolve keeping **both** intents (e.g. main's inline target editing + your color field). Migration conflicts → `/changing-the-schema` ("When main added a migration first").
  3. Re-run lint, typecheck, unit and e2e (drop the e2e DB if migrations changed), commit the merge with a message saying what was reconciled, push, re-check `mergeable`.
- Check whether main's new commits make anything in your PR stale (docs, plans) and fix it in a follow-up commit.
- Never merge the PR yourself unless the user explicitly says so in the current conversation.
