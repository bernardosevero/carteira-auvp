# Contributing

**English** · [Português](CONTRIBUTING.pt-BR.md)

Thanks for helping. This app is used by real people to decide where their money goes, so changes come with tests and a clear PR. If you use an AI agent, point it to [AGENTS.md](AGENTS.md): it has the same rules, plus playbooks in `.claude/skills/`.

## Setup

You need Node 24+ and Docker.

```bash
npm install
cp .env.example .env
docker compose up -d --wait
npm run db:migrate
npm run db:seed
npm run dev
```

For e2e tests also run `npx playwright install chromium`. The [README](README.md) explains every variable and command.

## From issue to PR

1. **Start from an issue.** For a bug or a feature, open one first with the template and wait for a maintainer to agree on the approach. Typos and small doc fixes can go straight to a PR.
2. **Respect the paths.** An issue lists the paths it may touch. If you need to change something outside them, say so in the issue before you do it.
3. **Branch** from `main`: `feat/…`, `fix/…`, `docs/…`, `chore/…`, `refactor/…` or `test/…`.
4. **Implement layer by layer**: schema → domain → features → page → e2e. The architecture rules are in [AGENTS.md](AGENTS.md#architecture); most of them are enforced by lint.
5. **Run the checks** below and open the PR with the template filled in.

## PR title and squash

PRs are **squash-merged**, so the PR title becomes the commit on `main`. It must be a [conventional commit](https://www.conventionalcommits.org/), and CI checks it:

```
<type>(<scope>): <description>
```

- Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`.
- Scopes (optional): `domain`, `server`, `quotes`, `auvp`, `allocation`, `contribution`, `assets`, `classes`, `questionnaire`, `auth`, `seed`, `ci`.
- Description in lowercase, no trailing period, under 72 characters: `feat(assets): add the sector field`.

Your branch's commits can be whatever helps you: only the title survives. A change that matters to people running an instance (behavior, setup, schema) also needs a changeset: run `npx changeset` and commit the file.

## Required checks

All of these run in CI and must be green:

```bash
npm run format:check   # Prettier (npm run format fixes it)
npm run lint           # ESLint, including the layer rules
npm run typecheck
npm run test:coverage  # unit tests; src/domain must stay ≥ 95% lines and branches
npm run e2e:covers     # every page has an e2e spec with `// covers: /route`
npm run e2e            # Playwright (needs the Docker Postgres)
```

- **New rule in `src/domain`?** Unit tests, including the edge cases.
- **New or changed screen?** An e2e spec that says `// covers: /route`, and screenshots on a phone in the light and dark themes in the PR.
- **Schema change?** Additive only (new nullable columns, new tables), with the migration from `npm run db:generate`, and the seed and tests updated in the same PR.

Optional: `npx lefthook install` runs Prettier and ESLint on staged files before each commit.

## Upstream or fork?

Each instance is a fork of this repository. Decide where a change belongs before you write it:

- **Upstream (a PR here):** bug fixes, new features useful to other AUVP clients, docs, tests and tooling. It must work for everyone, with no personal data and no AUVP content that isn't public.
- **Your fork only:** your own data, deploy settings, and changes that only make sense for your portfolio. Keep them small and in their own commits, so syncing stays easy.

To bring upstream changes into your fork: **Sync fork** on GitHub, or

```bash
git remote add upstream https://github.com/bernardosevero/carteira-auvp.git   # once
git fetch upstream
git merge upstream/main
npm install && npm run db:migrate
```

Migrations only add things, so a synced fork keeps its data.

## Never post

Issues and PRs are public. **Never** paste AUVP sessions, cookies or tokens, `.env` values, database URLs, your portfolio's real values or AUVP's non-public content (like the guiding question texts). See [SECURITY.md](SECURITY.md) for how to report a leak.

## Conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
