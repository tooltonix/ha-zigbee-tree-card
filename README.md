<img src="docs/images/logo.png" width="96" alt="Logo of Zigbee Tree Card: a leaf with the veins of a mesh">

# Zigbee Tree Card

Your Zigbee2MQTT mesh on a Home Assistant dashboard, as a compact list for the phone.

It is for everyone who runs Zigbee2MQTT and wants to know which device connects through which router, and why one of them keeps dropping out. A drawn map gets hard to read beyond about 20 devices. A list with one row per device does not.

**[Try the demo](https://tooltonix.github.io/ha-zigbee-tree-card/)** (all devices in it are invented)

> **Status:** early, version 0.x. The list, the diagnosis of problems, search and filters work. **Planned, not available yet:** ZHA, and a drawn tree and a radial layout for large screens. See the [roadmap](docs/roadmap.md).

## What it shows

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/list-dark.png">
  <img src="docs/images/list-light.png" width="560" alt="The card: an indented list of routers and devices with last seen, battery level and link quality. Round buttons for problems, scan and filters are at the top. One device without a reported route is listed below.">
</picture>

- Which router each device connects through. You can collapse and expand branches.
- What kind of device it is, by its icon: plug, thermostat, thermometer, window, door and more.
- Link quality as a number and as bars.
- When each device was last seen, and the battery level of battery devices.
- A warning for devices that are unavailable or not seen for a long time.
- Routers that did not answer the scan, or only in part.
- Devices without a usable link, under **No route reported**.

### Problems and filters

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/problems-dark.png">
  <img src="docs/images/problems-light.png" width="300" alt="The panel with problems: one unavailable plug with its likely cause and the two devices behind it, and five more kinds of problems.">
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/images/filters-dark.png">
  <img src="docs/images/filters-light.png" width="300" alt="The panel with search and filters: a search field, areas, device types, routers, end devices, weak links and most hops. Weak links are chosen, which leaves 10 of 19 devices.">
</picture>

- **Problems**, such as unavailable devices, poor links and low batteries. Tap an entry to see the devices, with the likely cause and a next step. The tree then shows only these devices.
- **Search** by name, area or model, and **filters** for routers, end devices, weak links, most hops, area and kind of device.

### Details

Tap a device to see its path to the coordinator, its area, model and values, and the likely cause of a problem. From there you can open its entity or, as an administrator, its device page. The card is available in English and German.

The card never controls, pairs, renames or removes devices.

## Requirements

- Home Assistant 2026.11 or newer.
- Zigbee2MQTT, connected to Home Assistant through the MQTT integration.
- For icons, battery levels, areas, models and warnings about unavailable devices: the Home Assistant integration (discovery) must be on in Zigbee2MQTT.

ZHA, deCONZ, Thread and Z-Wave are not supported.

<!-- ha-marketplace:exclude-start -->
## Installation

### From the Marketplace

The Marketplace is built into Home Assistant since version 2026.11 and replaces HACS. You need administrator rights.

1. Go to **Settings > Marketplace** and search for **Zigbee Tree Card**. If it is not listed, add it from its link as described below.
2. Open it and choose **Install**.
3. Reload the browser page.

New versions appear under **Settings > Updates**.

**Not listed?** The card is not in the default catalog yet. Add it from its link, which needs a GitHub account:

[![Open your Home Assistant instance and open this repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=tooltonix&repository=ha-zigbee-tree-card&category=plugin)

Or by hand:

1. Go to **Settings > Marketplace** and choose **Add from link**.
2. Enter `https://github.com/tooltonix/ha-zigbee-tree-card` and the type **Dashboard**. Connect your GitHub account if you are asked to.

Then install it as above.

### Manual

1. Download `zigbee-tree-card.js` from the [latest release](https://github.com/tooltonix/ha-zigbee-tree-card/releases).
2. Copy it to `/config/www/`. If you had to create the `www` folder, restart Home Assistant.
3. Go to **Settings > Dashboards**, open the menu and choose **Resources**.
4. Add `/local/zigbee-tree-card.js` as a **JavaScript module**.
5. Reload the browser page.

To update, replace the file and clear the browser cache.
<!-- ha-marketplace:exclude-end -->

## Add the card

Edit a dashboard, choose **Add card** and pick **Zigbee Tree Card**. Or add it as YAML:

```yaml
type: custom:zigbee-tree-card
```

As an administrator you need nothing else. Press the **Scan** button (the circular arrow) to create the first map. The map is kept in this browser only.

## Map package for other users

Users without administrator rights cannot receive the map from Zigbee2MQTT. The optional map package stores it in a sensor that all users can read. All devices then show the same map. The package adds a sensor, a button and an automation.

1. Copy [examples/network_map.yaml](examples/network_map.yaml) to `/config/packages/` and keep its name. If your Zigbee2MQTT base topic is not `zigbee2mqtt`, change both topics in the file.
2. Enable packages in `configuration.yaml`, if you have not done so:

   ```yaml
   homeassistant:
     packages: !include_dir_named packages
   ```

3. Exclude the sensor from the recorder. A map is larger than the recorder's limit for attributes.

   ```yaml
   recorder:
     exclude:
       entities:
         - sensor.zigbee_network_map
   ```

   If `configuration.yaml` already has a `homeassistant:` or `recorder:` section, add the lines there.

4. Restart Home Assistant.
5. Press **Scan** once.

Read-only users see the map but cannot start a scan.

To remove the package, delete the file and the lines from steps 2 and 3, then restart Home Assistant.

## Options

No option is required. You can also set these in the visual editor.

| Option | Default | Description |
|---|---|---|
| `title` | "Zigbee mesh" (translated) | Card title |
| `entity` | `sensor.zigbee_network_map`, if it exists | Map sensor from the map package |
| `scan_button` | `input_button.zigbee_map_scan` | Button that requests a scan |
| `show_scan` | `true` | Show the **Scan** button |
| `base_topic` | `zigbee2mqtt` | Zigbee2MQTT base topic |
| `stale_after` | `25` | Hours until a device counts as not seen for a long time |
| `battery_low` | `20` | Percentage up to which a battery counts as low |
| `thresholds.good` | `100` | Link quality from which a link is good |
| `thresholds.weak` | `30` | Link quality from which a link is weak. Below it is poor. Must be lower than `good`. |
| `language` | from Home Assistant | `en` or `de`. Other languages use English texts. |

Example:

```yaml
type: custom:zigbee-tree-card
stale_after: 48
thresholds:
  good: 120
  weak: 50
```

## Live values

The card works with the values stored in the map. For current values, enable two entities of each device. Zigbee2MQTT creates them **disabled**:

1. Go to **Settings > Devices & services > MQTT** and open a device.
2. Show its disabled entities.
3. Enable the **link quality** and **last seen** entities.

If there is no last seen entity, turn on `last_seen` in the advanced settings of Zigbee2MQTT, for example with `ISO_8601`.

## Scanning

The card never starts a scan on its own. Only the **Scan** button does. During a scan, the Zigbee network may respond more slowly for up to about two minutes.

## Troubleshooting

**The card is not found** ("Custom element doesn't exist"). Check that the resource is listed with the type JavaScript module. Then reload the page without the browser cache. In the Home Assistant app, reset the frontend cache in the app settings, or restart the app.

**No map appears.**

- Without the map package, only administrators can see a map, and only after a scan in that browser.
- With the package, press **Scan** once. Check that packages are enabled, that the file is called `network_map.yaml` (a hyphen is not allowed) and that you restarted Home Assistant.
- Check `base_topic` and the two topics in the package file.
- If you renamed the sensor, set `entity`.

**"The scan could not be started. You may not have permission."** Read-only users cannot scan. Other users without administrator rights need the map package.

**"No new map arrived."** The card waits 3 minutes. Check that Zigbee2MQTT is running and that the base topic is correct. With the package, check that the automation "Scan Zigbee map" is on. The old map stays visible.

**Devices under "No route reported".** The scan found no usable link for them. They may still work. A router can also answer a scan only in part. The card then marks it with **Incomplete answer**. A new scan often helps.

**"No answer" at a router.** This router did not answer the scan, so links can be missing. Check that it has power, then scan again.

**A window contact has a door icon.** Zigbee2MQTT reports contacts as doors. Open the settings of the entity in Home Assistant and choose **Show as: Window**.

**Link quality looks different from what you expect.** Radio chips measure it differently, so the numbers are not comparable between all devices. Adjust `thresholds` if needed.

**The tree differs from the Zigbee2MQTT map.** The scan does not ask for real routes. The card estimates the position of each router from link quality. Zigbee routes also change all the time.

## Themes

The card takes its colours and font from your theme, including dark themes and themes with translucent cards. Text sizes and the corners of buttons and dialogs are fixed. Details: [docs/themes.md](docs/themes.md).

If something is hard to read with your theme, please [open an issue](https://github.com/tooltonix/ha-zigbee-tree-card/issues) with the name of the theme.

## Accessibility

The card targets WCAG 2.2 AA. It is checked with automatic tests and by keyboard in a browser, but **not with real screen readers**. The results and known gaps are listed in [docs/accessibility.md](docs/accessibility.md).

If something does not work for you, for example with a screen reader, with large text or by keyboard, please [open an issue](https://github.com/tooltonix/ha-zigbee-tree-card/issues).

## Privacy

- The card makes no requests to third parties, has no telemetry and loads nothing from the internet.
- The map contains the names and addresses of your devices. Without the map package, it stays in the storage of your browser. With the package, it is stored in Home Assistant, and every user can read it.
- Do not post the map, the sensor's attributes or unedited screenshots publicly.

## Documentation

| Document | Content |
|---|---|
| [Specification](docs/spec.md) | Goals, behaviour, configuration, acceptance criteria |
| [Feature comparison](docs/comparison.md) | What the best existing card does and what this one adds |
| [Architecture](docs/architecture.md) | Data flow, modules, tree algorithm, tooling |
| [Testing](docs/testing.md) | Test-driven workflow, test layers, end-to-end setup |
| [Themes](docs/themes.md) | What follows the theme, variables, limits |
| [Accessibility](docs/accessibility.md) | Target, result for each WCAG criterion, known gaps |
| [Roadmap](docs/roadmap.md) | Milestones and definition of done |
| [Decisions](docs/adr/README.md) | Why the main choices were made |
| [Contributing](CONTRIBUTING.md) | Workflow, commits, releases |

## License

[MIT](LICENSE). The card contains [Lit](https://lit.dev), which has the BSD 3-Clause License.

This is an unofficial project. It is not affiliated with or endorsed by the Connectivity Standards Alliance. Zigbee is a trademark of the Connectivity Standards Alliance.
