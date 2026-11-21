---
name: working-on-issues
description: >
  End-to-end loop for implementing a GitHub issue in carteira-auvp: read the issue and its
  allowed paths, branch, implement layer by layer, verify (format, lint, typecheck, unit with
  coverage, e2e, visual) and hand off to a PR. Use when asked to "work on issue #N", "implement
  this issue", or when starting any feature or fix that has an issue.
---

# Working on an issue

## 1. Read before writing

1. `gh issue view <N> --json title,body,comments,labels` — the comments often change the plan.
2. Note three things from the issue:
   - **Paths it may create/edit.** Everything else is out of scope.
   - **Acceptance criteria.** Each one becomes a test (unit or e2e) or an explicit check.
   - Whether it **lists contract files** (`src/db/schema.ts`, `src/domain/types.ts`, `package.json`, …). If you need one it doesn't list, stop and comment on the issue.
3. Read the code you will touch end to end (schema → domain → feature → page → e2e). For a big issue, list the items and plan the order: schema first, then domain, then features/UI, then e2e, then docs.
4. `git fetch origin main` and branch from `origin/main`, so you start from what is merged.

## 2. Branch

`git switch -c feat/<short-name> origin/main` (or `fix/`, `docs/`, `chore/`, `refactor/`, `test/`). Never work on `main`.

## 3. Implement

- Schema change? → `/changing-the-schema` first; everything else depends on the inferred types.
- Pure rule? → `src/domain/`, see `/changing-domain-logic`.
- Screen? → `/building-screens`.
- Something the issue asks you to "validate" (an external URL, an API shape): check it for real (browser, `fetch`, `scripts/auvp-shape.ts`) and record what you found in a code comment and the PR body. Never guess.
- A change outside the allowed paths is acceptable only when the build breaks without it (e.g. `src/domain/test-helpers.ts` gaining a new column). Note it for the PR body.
- Never put AUVP's non-public content (question texts, real answers) or real portfolio values in code, fixtures or tests.

## 4. Verify

```bash
npm run format:check
npm run lint
npm run typecheck
npm run test:coverage   # src/domain ≥ 95% lines and branches
npm run e2e:covers      # every page has a `// covers: /route` spec
npm run e2e             # background; needs the Docker Postgres
```

- Add e2e coverage for each acceptance criterion visible in the UI (`/writing-e2e-tests`).
- UI change: take phone screenshots in light **and** dark (a throwaway Playwright spec, deleted afterwards) and look at them.
- If a test exposes a real bug in code you are not allowed to change, do not weaken the test: record it with `it.fails` plus a comment, and raise it in the PR body as a follow-up.

## 5. Hand off

- Update the README Mermaid diagram (both READMEs) if the architecture changed, and any doc whose scope covers the behavior.
- Add a changeset (`npx changeset`) if people running an instance will notice the change.
- Report: what each issue item became, deviations, test counts, and decisions the maintainer needs to make.
- Commit and open the PR when asked → `/opening-prs`.

## Definition of done

- [ ] Every acceptance criterion has a test or a written check, and every issue item is done or listed as a deviation.
- [ ] Only the issue's paths changed, or the exception is explained.
- [ ] `format:check`, `lint`, `typecheck`, `test:coverage`, `e2e:covers` and `e2e` are green.
- [ ] Visual changes were looked at on a phone viewport in both themes.
- [ ] Docs, diagram and changeset updated where they apply.
- [ ] Nothing sensitive in the diff (sessions, `.env` values, real portfolio, non-public AUVP content).
