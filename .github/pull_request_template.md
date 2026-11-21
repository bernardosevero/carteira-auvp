<!-- Title: a conventional commit, e.g. `feat(assets): add the sector field`. It becomes the squash commit on main. -->

Closes #

## What changed

<!-- One item per point of the issue: what it became, with file paths. -->

1.

## Deviations from the issue

<!-- Anything done differently, files touched outside the issue's paths, and why. "None" is fine. -->

## How it was tested

<!-- Commands and exact counts, e.g. `npm run test:coverage`: 1566 passed; `npm run e2e`: 58 passed. Say what you could NOT test. -->

- [ ] `npm run format:check`, `npm run lint`, `npm run typecheck`
- [ ] `npm run test:coverage` (src/domain ≥ 95%)
- [ ] `npm run e2e:covers` and `npm run e2e`

## Screenshots

<!-- Visual change? Phone screenshots in the light AND dark themes. Delete this section otherwise. -->

| Light | Dark |
| ----- | ---- |
|       |      |

## Checklist

- [ ] Nothing sensitive in the diff, the screenshots or this description: no AUVP sessions or tokens, no `.env` values, no real portfolio values, no non-public AUVP content ([SECURITY.md](../SECURITY.md)).
- [ ] A changeset (`npx changeset`) if this changes behavior, setup or the schema for people running an instance.
- [ ] Docs and the README architecture diagram updated, if this changes them.
