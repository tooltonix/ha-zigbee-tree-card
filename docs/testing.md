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

Most tests belong in the first two rows. End-to-end tests are slow, so they cover a few complete journeys only.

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
