---
name: opening-prs
description: >
  Commit, push and open or update a pull request in carteira-auvp: the PR title as a conventional
  commit (it becomes the squash commit), the PR template, checks before pushing, changesets, and
  keeping the PR mergeable when main moves (merge main, resolve, re-run). Use when asked to commit,
  create a PR, push, or when a PR has conflicts.
---

# Opening PRs

PRs are **squash-merged**. Your branch's commits disappear; the **PR title** becomes the commit on `main` and the **PR body** its message. Spend the care there.

## Before the first push

1. `git status` — stage only your work. Leave unrelated untracked files out.
2. Green locally: `npm run format:check && npm run lint && npm run typecheck && npm run test:coverage && npm run e2e:covers`, plus `npm run e2e` if UI or DB changed.
3. Read the diff for anything that must not be public: AUVP sessions/cookies/tokens, `.env` values, database URLs, real portfolio values, non-public AUVP content (question texts). See `SECURITY.md`.
4. README Mermaid diagram (both READMEs) updated if the architecture changed.
5. Changeset if people running an instance will notice the change (behavior, setup, schema): `npx changeset`, pick `patch`/`minor`/`major`, one sentence for them, commit the file. Refactors, tests and docs don't need one.

## Title

```
<type>(<scope>): <description>
```

- Types `feat` · `fix` · `docs` · `chore` · `refactor` · `test`.
- Scopes (optional) `domain`, `server`, `quotes`, `auvp`, `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `auth`, `seed`, `ci`.
- Description lowercase, no trailing period, < 72 chars, in English. `.github/workflows/pr-title.yml` fails the PR otherwise.

Branch commits may use the same format; they are not checked.

## Body

`git push -u origin <branch>`, then `gh pr create --base main --title "<title>" --body-file <file>` following `.github/pull_request_template.md`:

- `Closes #N.` when it completes the issue.
- **What changed** — one numbered item per issue item, saying what it became, with file paths.
- **Deviations from the issue** — anything done differently, files outside the allowed paths, and why.
- **How it was tested** — commands with exact counts (`npm run test:coverage`: 1566 passed; `npm run e2e`: 58 passed), plus what was _not_ tested (e.g. real AUVP, Vercel).
- **Screenshots** — phone, light and dark, for any visual change.
- **Checklist** — tick only what is true.
- End with the agent attribution line when an agent wrote it.

## Keeping it mergeable

- After the PR exists, push follow-up commits to the same branch; do not open a new PR.
- `gh pr view <N> --json mergeable,mergeStateStatus`. On `CONFLICTING`:
  1. `git fetch origin main && git merge origin/main`.
  2. Resolve keeping **both** intents. Migration conflicts → `/changing-the-schema` ("When main added a migration first").
  3. Re-run the checks (drop the e2e DB if migrations changed), commit the merge saying what was reconciled, push, re-check `mergeable`.
- Check whether main's new commits make anything in your PR stale (docs, plans) and fix it in a follow-up commit.
- Never merge the PR yourself unless the maintainer explicitly says so in the current conversation.

## Definition of done

- [ ] The title passes the conventional-commit check and reads well as the only line on `main`.
- [ ] The body follows the template, with exact test counts and what was not tested.
- [ ] CI is green (format, lint, typecheck, unit with coverage, route coverage, e2e, PR title).
- [ ] Screenshots in both themes for visual changes; a changeset when instance owners will notice.
- [ ] Nothing sensitive in the diff, the screenshots or the body.
- [ ] `mergeable` is `MERGEABLE`.
