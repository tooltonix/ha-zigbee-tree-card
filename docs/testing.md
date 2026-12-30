# Testing

## Test-driven workflow

1. Pick a requirement from [spec.md](spec.md).
2. Write a failing test whose title starts with its ID, for example `TREE-4: lists devices without links`.
3. Write the smallest code that passes.
4. Refactor with green tests.

A bug fix starts with a test that reproduces the bug.

Strict test-first applies to logic and behaviour. Pure styling is covered by a few screenshots instead.

## Layers

| Layer | Tool | Covers | Runs |
|---|---|---|---|
| Unit | Vitest | Tree, layout positions, search, filters, insights, link quality, configuration, device matching, translations | Every push |
| Property-based | fast-check | Random maps: no cycles, no lost or duplicated device, same result for any input order | Every push |
| Component | Vitest browser mode | Layouts, zoom and pan, details, rows, collapsing, scan states, keyboard, more-info event, escaping | Every push |
| End-to-end | Playwright | Full path with a real Home Assistant | Every pull request |
| Visual | Playwright screenshots | Phone and desktop, light and dark | Every pull request |
| Accessibility | Playwright with axe on the demo page | Every state of the card in both themes and languages: axe, keyboard, accessibility tree, reflow, text size, contrast, forced colours | Every pull request (`npm run build:demo`, then `npm run test:a11y`) |

Most tests belong in the first two rows. End-to-end tests are slow, so they cover a few complete journeys only.

## Accessibility and usability

axe finds only part of the problems. Each requirement (A11Y-*, USE-*) therefore has a fixed place where it is checked:

| Check | Where | Requirements |
|---|---|---|
| Texts: both languages complete, length | Unit | I18N-1, USE-7 |
| Roles, states, focus after an action, status messages | Component or Accessibility | A11Y-1, A11Y-4, A11Y-6, A11Y-9, A11Y-16, A11Y-17, A11Y-19, A11Y-20 |
| axe in every state, light and dark | Accessibility | A11Y-2, A11Y-5, A11Y-10 |
| Contrast of text, bars, icons, borders and focus, measured from the rendered colours in four themes. Text too, because axe skips it on layered backgrounds | Accessibility | A11Y-8, A11Y-10, A11Y-11, USE-2, THEME-2 |
| Translucent theme: nothing shines through. Dialog colour and font of the theme | Accessibility | THEME-3 to THEME-5 |
| Accessibility tree as a fixed snapshot | Accessibility | A11Y-18, A11Y-19 |
| 320 px, 320 × 256 px, 200 % text, text spacing | Accessibility | A11Y-13 to A11Y-15 |
| Forced colours, reduced motion | Accessibility | A11Y-3, A11Y-21 |
| Messages, tooltips, layout jumps, reset | Accessibility | USE-3 to USE-6, USE-8, USE-9 |
| Every colour comes from the theme. Every finished requirement has a test with its ID in the title | Unit | USE-1, THEME-1, all |
| axe, keyboard and the visual editor in a real Home Assistant | End-to-end | A11Y-1, A11Y-2, A11Y-20, A11Y-22 |
| Working through typical tasks in a browser, and looking at screenshots of the changed states | By hand, by the author of the change | USE-*, A11Y-12, A11Y-13, A11Y-21 |

**When it is required**

- Every change to the interface: all automatic checks, plus the last row for the states it touches. The pull request names the states and what was found.
- A new view, panel or dialog: add its states to the automatic checks in the same pull request.
- Before a release with changes to the interface: update the date and the results in [accessibility.md](accessibility.md).

**What the checks must not depend on:** the check by hand is done by whoever makes the change, a person or an AI agent, in a normal browser. No step needs a second person, a real phone or a real screen reader. What can only be checked that way is listed as "not verifiable" in accessibility.md. It is never assumed to work.

**Files:** `a11y/states.ts` brings the demo page into every state. A new state goes there, and the checks with axe, for contrast and for text that is cut off or overlaps include it. The checks of focus and accessibility tree name their states. `a11y/trees/` holds the accessibility trees. After an intended change, run `npm run test:a11y -- --update-snapshots` and read the difference like code.

**No simulated screen reader:** Guidepup's virtual screen reader was considered (maintained, MIT licence). It interprets the page with its own rules, and its support for shadow DOM is only days old. The checks read the accessibility tree of the browser instead, which real screen readers use too, and record what live regions announce.

A rule is never switched off and no exception is added to make a check pass. What cannot be fixed becomes a known gap with its reason.

## End-to-end setup

Docker Compose starts:

- **Home Assistant**, with a test configuration that uses the shipped `examples/network-map.yaml` unchanged
- **Mosquitto**
- **A Zigbee2MQTT stand-in**, a small script that publishes discovery messages and answers scan requests from fixtures. No radio is needed.

Journeys:

1. First use: no map yet → tap **Scan** → tree appears (MAP-2, MAP-6, TREE-1).
2. A device row shows battery, last seen and link quality from real entities (ROW-1, ROW-2).
3. A non-admin user sees the tree and can scan, using the map sensor.
4. Home Assistant restarts → the last map is still there (MAP-7).
5. The stand-in does not answer → timeout message, old tree stays (MAP-3).
6. A router fails to answer → hint and marker appear (MAP-5, TREE-4).
7. The card can be added and configured in the visual editor.
8. An administrator without the map package scans and sees the tree (SRC-1).
9. A router goes offline → one entry names it as the likely cause (INS-6).
10. Search, filter and path highlighting work the same in all layouts (LAY-7).
11. The interface is set to German → texts and device matching still work (I18N-1).

ZHA has no simulated radio here. Its adapter is tested with recorded, anonymised `zha/devices` answers, and before each release by someone with a real ZHA network.

Journey 10 runs in the list only until the other layouts exist. All journeys run in `e2e/card.spec.ts`, together with axe and keyboard checks. They run in a phone-sized window. Visual screenshot comparisons do not exist yet.

```bash
npm run build
docker compose -f e2e/compose.yaml up -d
npm run test:e2e
docker compose -f e2e/compose.yaml down -v
```

Start with a fresh instance each time, because the setup creates the users. `HA_VERSION` selects the Home Assistant version, `E2E_PORT` the port.

Tests wait for visible conditions, never for fixed times. The scan timeout is tested with a fake clock.

## README screenshots

`npm run build:demo && node scripts/screenshots.mjs` writes `docs/images/list-light.png` and `list-dark.png` from the demo. Set `CHROMIUM_PATH` to use an installed Chromium.

## Fixtures

- `small.json`: coordinator, two routers, three end devices
- `home.json`: an invented home with 36 devices, written by `generate.ts`. It has the quirks of real answers, such as a router that leaves out two devices
- 200 devices: generated in the test by the same script
- `zha.json`: answer with routing tables
- `failed-router.json`, `orphans.json`, `cyclic.json`, `malformed.json`

Fixtures use invented names and addresses. Never commit a real network map.

## CI

| Trigger | Jobs |
|---|---|
| Push | Type check, lint, unit, property and component tests, build, bundle size |
| Pull request | All of the above, end-to-end on the minimum and the current stable Home Assistant, build of the demo. Marketplace validation (`hacs/action`) needs a release, so it runs weekly and after each release |
| Weekly | End-to-end against the Home Assistant beta; a failure opens an issue |

Coverage must be at least 95 % of branches in `src/model`, `src/sources` and `src/config.ts`. There is no overall coverage target, because it rewards the wrong tests.
