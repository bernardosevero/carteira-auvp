# Changesets

A changeset is a short Markdown file that says what a PR changes for people running their own
instance, and whether it is a `patch`, `minor` or `major` change. `npm run version-packages`
turns the pending ones into a new version and a `CHANGELOG.md` entry.

- Add one with `npx changeset` in any PR that changes behavior, setup or the schema.
- Refactors, tests and docs-only PRs don't need one.
- The template is a private package (it is not published to npm), so a release is a version
  bump plus a git tag, not an `npm publish`. The wizard (`create-carteira-auvp`) will be the
  first published package.

See [the Changesets docs](https://github.com/changesets/changesets) for more.
