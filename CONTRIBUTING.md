# Contributing

Everyone who takes part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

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

The Marketplace check (`validate`) also runs on pull requests, but not for forks: it looks for the card in the releases of the repository, and a fork has none.

GitHub does not start CI for pull requests that a workflow opened. Push a commit to the release pull request to start it.

## Code

- Code, comments, documentation and issues are in English.
- User-visible text lives in `src/i18n/`, never in components.
- New runtime dependencies need a good reason and an ADR.

## User interface

These rules are binding for every change to the interface. The requirements are in [docs/spec.md](docs/spec.md) (A11Y-*, USE-*), the checks in [docs/testing.md](docs/testing.md#accessibility-and-usability).

- Use native elements: `button`, `input`, `select`, `dialog`, `ul`, headings. Add ARIA only for what HTML cannot say.
- Every control has a name in both languages, is at least 44 × 44 px and works by keyboard. An input field has a visible label.
- Everything that can be seen can also be read: a state, a warning or a match needs text or an ARIA state, not only a colour, an icon or a tooltip.
- Take colours from theme variables. Check the contrast in light and dark: 4.5:1 for text, 3:1 for icons, bars, borders and the focus.
- Card colours can be translucent. What lies on top of something else uses `--ztc-surface` or `--ztc-dialog` with `Canvas` below, see [docs/themes.md](docs/themes.md#translucent-colours). A new theme variable is added to the table there.
- Use relative line heights and `min-height`, never a fixed height for something that contains text.
- A new panel or dialog uses the existing pattern in `src/panel.ts`: native `showModal()`, a heading as its name, a close button, Esc, a tap next to it, focus back to its button. Closing keeps what the user entered.
- If an action removes the focused control, say where the focus goes.
- Results of an action are announced once. Live values are never announced.
- New states of the card join the automatic accessibility checks in the same pull request.
- Update [docs/accessibility.md](docs/accessibility.md) if the result for a criterion changes. Never write that something works for assistive technology if nobody tested it.

## Privacy

Never include real network maps, device addresses or screenshots with personal device names in issues, fixtures or documentation.
