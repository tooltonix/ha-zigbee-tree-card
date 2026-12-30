# Architecture

## Data flow

```mermaid
flowchart LR
  Z2M[Zigbee2MQTT] -- "networkmap response" --> Sensor[Map sensor, optional]
  Sensor -- "all users" --> Source
  Z2M -- "MQTT subscription, administrators" --> Source
  ZHA -. "planned: zha/devices, administrators" .-> Source
  Source[Source adapter] -- NetworkMap --> Model[Tree and insights]
  Registry[Registries, states, history] --> Model
  Model --> List
  Model -. planned .-> Layouts[Tree, Radial]
```

Dashed parts are planned and do not exist yet, see the [roadmap](roadmap.md).

The card has no backend. For Zigbee2MQTT it prefers the map sensor and otherwise subscribes to MQTT directly ([ADR 2](adr/0002-template-sensor-as-data-source.md)). Both ways produce the same `NetworkMap`. ZHA will do so too, and all layouts will draw the same tree.

## Network map package

Optional. [`examples/network_map.yaml`](../examples/network_map.yaml) contains a sensor that stores the map, a button and an automation that requests a scan.

The end-to-end tests use this file unchanged and under its own name. Notes:

- Home Assistant takes the file name as the name of the package, so it may contain only lower-case letters, digits and underscores.
- Trigger-based template sensors are restored with their attributes after a restart (MAP-7).
- Large maps exceed the recorder's attribute limit. The README tells users to exclude this sensor from the recorder.
- `schema` is the version of the sensor definition. The card does not read it yet, because there is only one version.
- The map contains device addresses and names. The README warns before users post it publicly.

## Scan request

Topic `<base_topic>/bridge/request/networkmap`, payload `{"type": "raw", "routes": false}`. Routes are left out because they add one more request per router.

Who may do what (tested with Home Assistant 2026.12.4):

| | Administrator | User | Read-only user |
|---|---|---|---|
| Read the map sensor | yes | yes | yes |
| Subscribe to MQTT | yes | no | no |
| Call `mqtt.publish` | yes | no | no |
| Script that publishes | yes | no; `script.turn_on` even reports success | no |
| Button plus automation | yes | yes | no |

## Modules

```text
src/
  zigbee-tree-card.ts   Lit element: header, state, events
  layouts/list.ts       Indented list
  details.ts            Device details
  panel.ts              Frame of the panels: title, result, buttons
  filter-panel.ts       Panel with search and filters
  problem-panel.ts      Panel with problems and likely causes
  editor.ts             Form schema for the visual editor
  scan.ts               Scan state and timeout
  config.ts             Defaults and validation
  model/
    types.ts            NetworkMap, MeshNode, MeshLink, TreeNode
    build-tree.ts       Links → tree (pure)
    link-quality.ts     Levels and bars (pure)
    battery.ts          Level of a battery (pure)
    time.ts             Points in time from untrusted data (pure)
    search.ts           Search, filters, paths (pure)
    insights.ts         Problems (pure)
    diagnosis.ts        Likely causes, INS-5 and INS-6 (pure)
  sources/
    zigbee2mqtt.ts      Map sensor or MQTT response → NetworkMap
    z2m-live.ts         MQTT subscription with browser cache
  ha/
    device-data.ts      Registry and states → battery, last seen, LQI
    battery-history.ts  Last known battery level of unavailable devices
    types.ts            The few Home Assistant types we need
  i18n/                 en.json, de.json, lookup
examples/network_map.yaml
demo/                   Static demo with fake data
a11y/                   Accessibility checks on the demo, see testing.md
test/                   See testing.md
```

**Planned files, not there yet:**

| File | Purpose | Milestone |
|---|---|---|
| `layouts/tree.ts`, `radial.ts`, `pan-zoom.ts` | Drawn layouts | Big screen |
| `model/layout.ts` | Node positions for Tree and Radial | Big screen |
| `sources/source.ts` | Common interface of the sources | ZHA and batteries |
| `sources/zha.ts` | `zha/devices` → `NetworkMap` | ZHA and batteries |
| `model/anonymise.ts` | Export for bug reports | Insights |

Rules:

- `model/` imports neither Lit nor Home Assistant code. It receives the current time as an argument.
- Only `sources/` knows the field names of Zigbee2MQTT, and later of ZHA.
- Layouts receive finished positions and paths. They contain no mesh logic.
- Lit is the only runtime dependency. Tree and Radial will be drawn as SVG without a graph library.

## Tree algorithm

A link means: `target` (whose table was read) lists `source` as a neighbour. `relationship` describes the neighbour: 0 = parent, 1 = child, 2 = sibling, 3 = none.

1. Drop links to unknown nodes and links from a node to itself.
2. Collect explicit parents. Relationship 1 makes `target` the parent of `source`; relationship 0 makes `source` the parent of `target`. Only routers and the coordinator can be parents. If several are claimed, the highest LQI wins, then the lowest ID.
3. Place routers on the cheapest path to the coordinator (Dijkstra). Each link gets a cost from 1 (strong) to 7 (poor), modelled on Zigbee's own link cost, so one weak link costs more than an extra strong hop. If both directions were reported, the weaker value counts.

   | Link quality | 200+ | 165+ | 130+ | 95+ | 60+ | 30+ | below, or unknown |
   |---|---|---|---|---|---|---|---|
   | Cost | 1 | 2 | 3 | 4 | 5 | 6 | 7 |

   A parent that a router reports is ignored. It names the device the router once joined through, not the one it uses today.
4. *Planned with ZHA:* if the source reports a real route from a router to the coordinator (ZHA routing tables), use it instead, unless it would create a cycle.
5. Attach each end device to its explicit parent. Without one, use the router with the best link and mark it as estimated.
6. Everything else goes under **No route reported**.

Ties are broken by ID, so the result is always the same for the same input. The cost table was chosen with three scans of one real mesh (12 routers): the even steps gave the same router positions in every scan, while the first draft had a cliff at 150 and moved routers around. It has not been compared with real routing tables.

This differs from the original card, which prefers the parent a router reports and otherwise the strongest single link. In the real mesh that put two routers behind links of 46 and 57 although they heard the coordinator with about 100.

**Limit to document:** without a reported route, a router's position is an estimate. Zigbee routes change constantly.

**Incomplete answers:** a router can answer and still leave devices out. In two of three real scans, one plug sent a page of its neighbour table twice, and the two devices on the page it skipped had no link at all. They appear under **No route reported**, although they work. `home.json` reproduces this. A neighbour that appears twice in one table is the sign of it (MAP-10), but nothing in the map says which devices are missing.

## Matching devices to entities

Names and entity IDs are translated and editable, so they are not used for matching. `unique_id` is neither, but the frontend's `hass.entities` leaves it out. The card therefore loads `config/entity_registry/list` once and again when the registry changes.

| Data | How it is found |
|---|---|
| Device | Device registry identifier `["mqtt", "zigbee2mqtt_<ieee address>"]` |
| Battery | `device_class: battery` with unit `%` |
| Link quality | Entity registry `unique_id` is `<ieee address>_linkquality_<base topic>`; fallback: LQI from the map |
| Last seen | Entity registry `unique_id` is `<ieee address>_last_seen_<base topic>`; fallback: `last_seen` from the map |
| Area, model | Device registry |
| Battery type | *Planned:* Battery Notes entity on the same device; optional library |
| Kind of device | Domain and device class of its entities, first match: climate, lock, cover, fan, light, smoke, moisture, motion, window, door, switch or power, temperature or humidity. Diagnostic and configuration entities are skipped. |
| Main entity | First match by domain: climate, light, cover, lock, fan, switch, binary_sensor, sensor. Diagnostic and configuration entities are skipped. Within a domain, the device class decides, for example temperature before humidity before anything else. |

Zigbee2MQTT creates the link quality and last seen entities **disabled by default**. The card must be useful without them. The README explains how to enable them for live values.

*Planned:* for ZHA, devices are matched by the registry identifier `["zha", "<ieee address>"]`.

All users, including read-only ones, can read the device and entity registries.

## Tooling

| Purpose | Choice |
|---|---|
| Language | TypeScript, `strict` |
| UI | Lit 3 |
| Build | Vite in library mode, one ES module `dist/zigbee-tree-card.js` |
| Unit and component tests | Vitest, component tests in a real browser |
| End-to-end tests | Playwright, axe for accessibility |
| Lint and format | Biome |
| Dependencies | npm lockfile, Dependabot |
| CI | GitHub Actions, pinned by commit hash, minimal permissions |

Exact versions are pinned in `package-lock.json` when the project is set up.

## Packaging

- Category `plugin` ("Dashboard" in the Marketplace). `hacs.json` contains `name`, `filename` and `homeassistant`.
- `filename` is `zigbee-tree-card.js`, because the repository name has the `ha-` prefix.
- `dist/` is not committed. The release workflow builds the file and attaches it to the GitHub release.
- Minimum version: Home Assistant 2026.11, the first one with the built-in Marketplace.
