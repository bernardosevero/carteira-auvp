---
name: contributing-upstream
description: >
  Decide whether a change to carteira-auvp belongs upstream (bernardosevero/carteira-auvp) or
  only in a personal fork, how to keep fork-only changes easy to sync, and how to pull upstream
  into a fork without losing data. Use when working in a fork, before opening a PR upstream,
  when asked to "sync the fork" or "update from upstream", or when a change mixes personal and
  general parts.
---

# Contributing upstream

Every instance is a fork of `bernardosevero/carteira-auvp` (the upstream). Code evolves upstream; forks sync from it and keep their own data in their own database.

## Upstream or fork?

Ask of every change: **would another AUVP client running an instance want this, unchanged?**

| Upstream (PR to `bernardosevero/carteira-auvp`)                        | Fork only                                                                    |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Bug fixes, in any layer                                                | Your deploy settings (Vercel project, domains)                               |
| Features useful to other people, behind data they configure in the app | Rules that only fit your portfolio (a hard-coded class, ticker or threshold) |
| Docs, tests, tooling, accessibility                                    | Your own branding or copy                                                    |
| New quote sources or AUVP modules (read only)                          | Experiments you don't intend to maintain                                     |

- Something personal often hides a general feature: "ABTC11 must count as crypto" is already general (classes are user data). Prefer making it configurable upstream over hard-coding it in the fork.
- Upstream code never contains personal data or AUVP's non-public content. Data lives in each instance's database.
- When a change mixes both, split it: the general part goes upstream first, the personal part stays a small commit in the fork.

## Sending a change upstream

1. Open or find an issue upstream; agree on the approach and the paths.
2. Branch from **upstream's** `main`, not from your fork's `main` (it may carry personal commits):
   ```bash
   git remote add upstream https://github.com/bernardosevero/carteira-auvp.git   # once
   git fetch upstream
   git switch -c feat/<name> upstream/main
   ```
3. Implement and verify as in `/working-on-issues`; open the PR against `bernardosevero/carteira-auvp:main` (`/opening-prs`).
4. After it is merged, sync your fork (below) and delete the branch.

## Syncing a fork

```bash
git fetch upstream
git switch main
git merge upstream/main          # or "Sync fork" on GitHub when the fork has no own commits
npm install
npm run db:migrate               # locally; Vercel runs it on deploy
```

- Migrations are additive, so the data survives. Production applies them on the next deploy (`vercel-build`).
- Conflicts usually come from fork-only commits touching the same lines. Keep fork-only changes few and isolated (one commit per change, ideally in files upstream rarely touches) so this stays rare.
- If your fork has a migration upstream doesn't: rename it after upstream's latest one (`/changing-the-schema`, "When main added a migration first"), or better, send it upstream.
- Read the new `CHANGELOG.md` entries for anything that needs a manual step (a new env var, a re-login).

## Definition of done

- [ ] The change is on the right side: general parts upstream, personal parts in the fork, split when mixed.
- [ ] An upstream PR branches from `upstream/main` and carries no personal commits, data or non-public AUVP content.
- [ ] After a sync: `npm install`, migrations applied, and the app still shows your data.
- [ ] Manual steps from the changelog (env vars, re-login) done.
