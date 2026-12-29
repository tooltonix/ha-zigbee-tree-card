# Contributing

## Workflow

1. Open an issue first for anything larger than a small fix.
2. Create a branch from `main`. Nobody pushes to `main` directly.
3. Work test-first, see [docs/testing.md](docs/testing.md).
4. Open a pull request. CI must be green. Changes are squash-merged.

Changes in behaviour update [docs/spec.md](docs/spec.md) in the same pull request. Decisions that are hard to reverse get an ADR.

## Commits and releases

- Pull request titles follow [Conventional Commits](https://www.conventionalcommits.org), for example `feat: show routers that did not answer`.
- Versions follow [Semantic Versioning](https://semver.org). Changing an option, the element name or the sensor schema incompatibly is a breaking change.
- release-please prepares the changelog and version. Merging its pull request creates the tag and the release with the built file.

## Repository rules

The ruleset `protect-main` requires a pull request and three green checks: `check`, `e2e (2026.11)` and `e2e (2026.12)`. The names contain the Home Assistant versions of the test matrix. Whoever changes the matrix also changes the ruleset, otherwise pull requests wait for a check that never runs.

GitHub does not start CI for pull requests that a workflow opened. Push a commit to the release pull request to start it.

## Code

- Code, comments, documentation and issues are in English.
- User-visible text lives in `src/i18n/`, never in components.
- New runtime dependencies need a good reason and an ADR.

## Privacy

Never include real network maps, device addresses or screenshots with personal device names in issues, fixtures or documentation.
