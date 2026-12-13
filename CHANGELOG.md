# carteira-auvp

## 0.2.1

### Patch Changes

- a186d00: The build log no longer shows a "[quotes] … Dynamic server usage" line per quote: the quote providers hand Next's prerender signal back instead of logging it as a failed quote.

## 0.2.0

### Minor Changes

- 8b20e85: First steps on an empty instance: with no classes, the home page lists what to set up and in which order. The questions page says where to start when a questionnaire is empty, and the "Critério" field lists the criteria AUVP can answer. The README has a matching "First steps with your own data" section.
- a8f9f97: Quality gates: Prettier formatting, type-aware lint rules and layer boundaries, a 95% coverage gate on `src/domain`, an e2e route-coverage check, PR title validation, Dependabot and Changesets.

## 0.1.0

- First version of the template: the app as it ran for its first user, with a demo portfolio, example questions and a single baseline migration.
