# Architecture

## Data flow

```mermaid
flowchart LR
  Z2M[Zigbee2MQTT] -- "networkmap response" --> Sensor[Map sensor, optional]
  Sensor -- "all users" --> Source
  Z2M -- "MQTT subscription, administrators" --> Source
  ZHA -- "zha/devices, administrators" --> Source
  Source[Source adapter] -- NetworkMap --> Model[Tree and insights]
  Registry[Registries, states, history] --> Model
  Model --> Layouts[List, Tree, Radial]
```

The card has no backend. For Zigbee2MQTT it prefers the map sensor and otherwise subscribes to MQTT directly ([ADR 2](adr/0002-template-sensor-as-data-source.md)). All sources produce the same `NetworkMap`, and all layouts draw the same tree.

## Network map sensor

Optional. Shipped as `examples/network-map.yaml`:

```yaml
template:
  - triggers:
      - trigger: mqtt
        topic: zigbee2mqtt/bridge/response/networkmap
    conditions:
      - condition: template
        value_template: >-
          {{ trigger.payload_json.status == 'ok'
             and trigger.payload_json.data.type == 'raw' }}
    sensor:
      - name: Zigbee network map
        unique_id: zigbee_tree_card_network_map
        device_class: timestamp
        state: "{{ now().isoformat() }}"
        attributes:
          schema: 1
          nodes: >-
            {% set ns = namespace(items=[]) %}
            {% for n in trigger.payload_json.data.value.nodes %}
              {% set ns.items = ns.items + [{
                'id': n.ieeeAddr, 'name': n.friendlyName, 'type': n.type,
                'last_seen': n.lastSeen | default(none),
                'failed': n.failed | default([]) }] %}
            {% endfor %}
            {{ ns.items }}
          links: >-
            {% set ns = namespace(items=[]) %}
            {% for l in trigger.payload_json.data.value.links %}
              {% set ns.items = ns.items + [{
                'source': l.source.ieeeAddr, 'target': l.target.ieeeAddr,
                'lqi': l.lqi, 'relationship': l.relationship }] %}
            {% endfor %}
            {{ ns.items }}
```

This is a draft and must pass the end-to-end tests before it ships. Notes:

- Trigger-based template sensors are restored with their attributes after a restart (MAP-7).
- Large maps exceed the recorder's attribute limit. The README tells users to exclude this sensor from the recorder.
- `schema` lets the card detect an outdated sensor definition and say so.
- The map contains device addresses and names. The README warns before users post it publicly.

## Scan request

Topic `<base_topic>/bridge/request/networkmap`, payload `{"type": "raw", "routes": false}`. Routes are left out because they add one more request per router.

## Modules

```text
src/
  zigbee-tree-card.ts   Lit element: header, state, events
  layouts/              list.ts, tree.ts, radial.ts, pan-zoom.ts
  details.ts            Device details
  editor.ts             Form schema for the visual editor
  config.ts             Defaults and validation
  model/
    types.ts            NetworkMap, MeshNode, MeshLink, TreeNode
    build-tree.ts       Links → tree (pure)
    link-quality.ts     Levels and bars (pure)
    layout.ts           Node positions for Tree and Radial (pure)
    search.ts           Search, filters, paths (pure)
    insights.ts         Problems, changes, router impact, areas (pure)
    diagnosis/          One file per rule for INS-5 to INS-7 (pure)
    anonymise.ts        Export for bug reports (pure)
  sources/
    source.ts           Interface: attributes → NetworkMap
    z2m-sensor.ts       Map sensor
    z2m-live.ts         MQTT subscription with browser cache
    zha.ts              zha/devices
  ha/
    device-data.ts      Registry and states → battery, last seen, LQI
    types.ts            The few Home Assistant types we need
  i18n/                 en.json, de.json, lookup
examples/network-map.yaml
demo/                   Static demo with fake data
test/                   See testing.md
```

Rules:

- `model/` imports neither Lit nor Home Assistant code. It receives the current time as an argument.
- Only `sources/` knows the field names of Zigbee2MQTT and ZHA.
- Layouts receive finished positions and paths. They contain no mesh logic.
- Lit is the only runtime dependency. Tree and Radial are drawn as SVG without a graph library.

## Tree algorithm

A link means: `target` (whose table was read) lists `source` as a neighbour. `relationship` describes the neighbour: 0 = parent, 1 = child, 2 = sibling, 3 = none.

1. Drop links to unknown nodes and links from a node to itself.
2. Collect explicit parents. Relationship 1 makes `target` the parent of `source`; relationship 0 makes `source` the parent of `target`. Only routers and the coordinator can be parents. If several are claimed, the highest LQI wins, then the lowest ID.
3. Place routers on the cheapest path to the coordinator (Dijkstra). Each link gets a cost from 1 (strong) to 7 (poor), modelled on Zigbee's own link cost, so one weak link costs more than an extra strong hop. If both directions were reported, the weaker value counts.
4. If the source reports a real route from a router to the coordinator (ZHA routing tables), use it instead, unless it would create a cycle.
5. Attach each end device to its explicit parent. Without one, use the router with the best link and mark it as estimated.
6. Everything else goes under **No route reported**.

Ties are broken by ID, so the result is always the same for the same input. The exact mapping from link quality to cost is fixed in milestone 0 with real maps.

This differs from the original card, which attaches each router through the strongest single link. That can produce long chains which real traffic would not take.

**Limit to document:** without a reported route, a router's position is an estimate. Zigbee routes change constantly.

## Matching devices to entities

Names and entity IDs are translated and editable, so they are not used for matching.

| Data | How it is found |
|---|---|
| Device | Device registry identifier `["mqtt", "zigbee2mqtt_<ieee address>"]` |
| Battery | `device_class: battery` with unit `%` |
| Link quality | Unit `lqi`; fallback: LQI from the map |
| Last seen | `device_class: timestamp` and an entity ID or original name of `last_seen`; fallback: `last_seen` from the map |
| Area, model | Device registry |
| Battery type | Battery Notes entity on the same device; optional library |
| Main entity | First match by domain: climate, light, cover, lock, fan, switch, binary_sensor, sensor. Diagnostic and configuration entities are skipped. |

Zigbee2MQTT creates the link quality and last seen entities **disabled by default**. The card must be useful without them. The README explains how to enable them for live values.

For ZHA, devices are matched by the registry identifier `["zha", "<ieee address>"]`.

To verify in milestone 0: which registry fields a non-admin user receives, the unit of the link quality sensor, and a language-independent way to identify last seen. If the last one fails, the map value is used.

## Tooling

| Purpose | Choice |
|---|---|
| Language | TypeScript, `strict` |
| UI | Lit 3 |
| Build | Vite in library mode, one ES module `dist/zigbee-tree-card.js` |
| Unit and component tests | Vitest, component tests in a real browser |
| End-to-end tests | Playwright, axe for accessibility |
| Lint and format | Biome |
| Dependencies | npm lockfile, Renovate |
| CI | GitHub Actions, pinned by commit hash, minimal permissions |

Exact versions are pinned in `package-lock.json` when the project is set up.

## Packaging

- Category `plugin` ("Dashboard" in the Marketplace). `hacs.json` contains `name`, `filename` and `homeassistant`.
- `filename` is `zigbee-tree-card.js`, because the repository name has the `ha-` prefix.
- `dist/` is not committed. The release workflow builds the file and attaches it to the GitHub release.
- Minimum version: Home Assistant 2026.11, the first one with the built-in Marketplace.
