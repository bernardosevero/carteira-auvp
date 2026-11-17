---
name: working-on-issues
description: >
  End-to-end loop for implementing a GitHub issue in carteira-auvp: read the issue and its
  allowed paths, translate pt-BR names, branch, implement layer by layer, verify (lint, typecheck,
  unit, e2e, visual) and hand off to a PR. Use when the user says "work on issue #N", "work on the
  open issue", "implement the spec", or starts any feature/fix that has an issue.
---

# Working on an issue

## 1. Read before writing

1. `gh issue list --state open` → `rtk proxy gh issue view <N> --json title,body,comments,labels` (plain `gh issue view` can come back empty through the rtk hook).
2. Note three things from the issue:
   - **"Pode criar/editar"** — the paths you may touch. Everything else is out of scope.
   - **Critérios de aceite** — each one becomes a test (unit or e2e) or an explicit check.
   - Whether it **authorizes contract changes** (`schema.ts`, `types.ts`, `package.json`, …). If not and you need one, stop and comment on #2.
3. Translate Portuguese names with the naming map in `AGENTS.md` before naming anything.
4. Read the code you will touch end to end (schema → domain → feature → page → e2e). For a big issue, list the items and plan the order: schema first, then domain, then features/UI, then e2e, then docs.
5. If `main` moved since your checkout: `git fetch origin main` and branch from `origin/main`.

## 2. Branch

`git switch -c feat/<short-name> origin/main` (or `fix/`, `docs/`, `chore/`). Never work on `main`.

## 3. Implement

- Schema change? → `/changing-the-schema` first; everything else depends on the inferred types.
- Pure rule? → `src/domain/`, see `/changing-domain-logic`.
- Screen? → `/building-screens`.
- Something the issue asks you to "validate" (an external URL, an API shape): check it for real (browser pane / `fetch`) and record what you found in a code comment and the PR body. Never guess.
- A change outside the allowed paths is acceptable only when the build breaks without it (e.g. `src/domain/test-helpers.ts` gaining new columns). Note it for the PR body.

## 4. Verify

```bash
npm run lint
npm run typecheck
npm test
npm run e2e        # background; needs docker Postgres
```

- Add e2e coverage for each acceptance criterion visible in the UI (`/writing-e2e-tests`).
- UI change: take phone screenshots in light **and** dark (a throwaway Playwright spec writing to the scratchpad, deleted afterwards) and look at them.
- If a test exposes a real bug in code you are not allowed to change, do not weaken the test: record it with `it.fails` plus a comment, and raise it in the PR body as a follow-up.

## 5. Hand off

- Update the README Mermaid diagram if the architecture changed, and any doc whose scope covers the behavior.
- Report to the user: what each issue item became, deviations, test counts, and decisions they need to make.
- Commit and open the PR only when the user asks → `/opening-prs`.
