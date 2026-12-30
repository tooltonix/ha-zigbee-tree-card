# Specification

Status: 2026-12-30. This document describes version 1.0. Requirements marked **Planned** are not implemented yet, everything else is. The order of the work is in the [roadmap](roadmap.md). Requirement IDs are stable; tests refer to them.

## 1. Problem

Zigbee2MQTT knows how the mesh is connected, but its map is a graph. Beyond about 20 devices a graph is hard to read on a phone. An indented list with one row per device stays readable at any size. On a large screen, a drawn tree gives a better overview, so version 1.0 offers both.

Version 1.0 covers everything the most complete existing card offers and adds what is missing there. See the [feature comparison](comparison.md).

## 2. Goals and non-goals

**Goals**

- One readable row per device at 320 px width, without horizontal scrolling.
- Zigbee2MQTT and ZHA in one card (ZHA is planned).
- With Zigbee2MQTT, works for every Home Assistant user, not only administrators.
- Finds problems for the user instead of only drawing the mesh.
- Independent of the Home Assistant language and of entity names.
- Honest about missing or outdated data.

**Non-goals for 1.0**

- Free-form graph and floor plan views.
- A separate battery list. Battery level appears at the device itself, and a filter shows low batteries within the mesh.
- Controlling, pairing, renaming or removing devices.
- Long-term history or statistics.
- Notifications. A card runs only while its dashboard is open; blueprints may follow later.
- deCONZ, Thread and Z-Wave.

## 3. Requirements

### Layouts

| ID | Requirement |
|---|---|
| LAY-1 | **List** (default): an indented list with one row per device. Names use up to two lines. After four hops the indent stops. The details then show how deep a device is (DET-1), and screen readers hear the level in its row. |
| LAY-2 | **Planned.** **Tree**: coordinator on the left, routers and their devices to the right. |
| LAY-3 | **Planned.** **Radial**: coordinator in the centre, one ring per hop. |
| LAY-4 | **Planned.** The header switches layouts. The choice is remembered per browser; `view` sets the first one. If browser storage is unavailable, the card still works. |
| LAY-5 | **Planned.** Tree and Radial support zoom by wheel and pinch, panning, and **Fit to view**. They open with the coordinator visible. On touch screens, one finger still scrolls the page until the user activates the map. |
| LAY-6 | **Planned.** The card fills a panel view. In other views, `height` applies to Tree and Radial; List grows with its content. |
| LAY-7 | **Planned.** All layouts show the same parents, selection, search and filters. |

### Networks

| ID | Requirement |
|---|---|
| SRC-1 | Zigbee2MQTT works for administrators without any YAML: the card receives the scan result directly and keeps it in the browser. |
| SRC-2 | With the optional map package (sensor, button, automation), Zigbee2MQTT also works for users without administrator rights, and all devices share one map. Read-only users see the map; if they press **Scan**, a message says that they lack permission. |
| SRC-3 | **Planned.** ZHA works for administrators, because Home Assistant restricts its network data to them. Other users see a short explanation. |
| SRC-4 | **Planned.** If both networks exist, the header switches between them. Networks that are not set up are not offered. |

### Tree structure

| ID | Requirement |
|---|---|
| TREE-1 | The coordinator is the root. Routers and end devices are nested below their parent. |
| TREE-2 | Within a level, routers come first, then end devices. Each group is sorted by name using the user's locale. |
| TREE-3 | A node with children can be collapsed and expanded. Everything is expanded initially. The state lasts while the card is on screen. |
| TREE-4 | Devices without a usable link appear under **No route reported**, never silently dropped. A short text explains that the device may still be working. |
| TREE-5 | Malformed or cyclic links never cause an endless loop or an error card. |
| TREE-6 | The card says that router positions are estimated, unless the network reported a real route. |

### Device row

| ID | Requirement |
|---|---|
| ROW-1 | A row shows an icon for the kind of device (for example plug, thermostat or window contact; without a match, for its role in the mesh), the name, last seen, and link quality as a number plus bars. |
| ROW-2 | A battery device also shows its battery level with an icon in the same row, coloured green above 50 %, orange above 20 % and red from 20 % down. Mains-powered devices show none. |
| ROW-3 | Missing values are omitted or shown as "–". They are never shown as 0. |
| ROW-4 | A device not seen for `stale_after` hours, or reported unavailable, is dimmed and carries a warning icon with text for screen readers. Without a live last seen value, the hours count up to the scan, because the map says nothing about the time after it. |
| ROW-5 | Tapping a device selects it and opens its details (DET-1). |
| ROW-6 | Connector lines use the colour of the child's link quality. Colour is never the only signal. |

### Find and follow

| ID | Requirement |
|---|---|
| FIND-1 | Search by name, area and model, ignoring case and accents. It marks the matches and scrolls to the first. Enter or **Show** in the panel (FIND-6) closes it and leads to the match. The bar at the bottom of the card then shows the position among the matches, and a button moves to the next. Battery types follow with DET-2. |
| FIND-2 | Selecting a device fades everything but the device and its path to the coordinator, and shows its name in bold. The background of a row never changes, neither when selected nor with the focus or under the pointer. The text of faded rows stays readable. |
| FIND-3 | Filters: routers, end devices, weak links and most hops. They apply at once and can be combined. Each number says what a tap leaves, so it counts with all other filters. With none left, the filter is disabled. Most hops looks at the devices the other filters leave. Matching devices stay visible together with their path. |
| FIND-4 | A visible **Clear** button in the panel and in the bar at the bottom of the card resets selection, search and filters. Esc does the same while no panel or dialog is open. Closing the panel resets nothing. |
| FIND-5 | Two dropdowns filter by area and by kind of device (ROW-1). They show the current choice. They offer only what occurs in the mesh, with the number of devices that the other filters leave, and combine with them. |
| FIND-6 | The header has up to three round buttons with an icon only: problems (only if there are any), **Scan** and filter. Numbers show how many problems and how many active filters there are; a search counts as one. The buttons for problems and filters each open a panel that slides in from the right, on phones too. A panel closes with Esc, its close button or a tap next to it, and the focus returns to its button. |
| FIND-7 | Each panel says how many devices are left. Its button **Show** closes the panel and moves the focus to the current match, or to the first device that is left. |
| FIND-8 | An open problem and the search with its filters replace each other: choosing one resets the other, and the panel says so beforehand. Starting a scan resets both. |

### Device details

| ID | Requirement |
|---|---|
| DET-1 | Details show temperature and humidity if the device measures them, model, area, hops, link quality, battery, last seen and the way to the coordinator, with buttons for the device page, more-info and collapsing the branch. The way is a small tree with one stop per line, from the coordinator at the top down to the device. After four steps the indent stops. It is the way of the list, so it is estimated where the list is. On phones they open as a bottom sheet. |
| DET-2 | **Planned.** Battery type (for example `2× AA`) comes from Battery Notes entities if that integration is installed. Downloading its public library instead is possible but off by default (SAFE-3). |
| DET-3 | The details of an unavailable device show its last known battery level with its age, taken from Home Assistant's history (ten days by default). |

### Insights

| ID | Requirement |
|---|---|
| INS-1 | A panel (FIND-6) lists the problems: unavailable, not seen for a long time, routers without or with an incomplete answer, no route, poor links, low batteries. For example "2 poor links" and "1 router did not answer". Weak links do not count, because every larger mesh has some. Tapping an entry lists its devices and filters the tree to them, and tapping a device closes the panel and leads to its row. With no problems, there is no button for them. |
| INS-2 | **Planned.** Changes since the previous scan: new, missing and moved devices, and links that changed level. |
| INS-3 | **Planned.** For a router: how many devices hang on it, and which routers below it have no other reported link. End devices usually find a new parent, so the card must not claim they would fail. |
| INS-4 | **Planned.** Export the map with invented names and addresses for bug reports. |
| INS-5 | Plain-language diagnosis for a device that is unavailable, stale, weakly connected or without a reported route: likely causes, most likely first, and one next step for each. |
| INS-6 | If a router is unavailable and at least two devices below it are too, the card shows one entry naming the router as the likely cause instead of separate warnings. |
| INS-7 | **Planned.** Suggestions for weak spots, for example "Three devices in the bathroom have weak links. A mains-powered router nearby would probably help." A suggestion always names the data behind it. |
| INS-8 | **Planned.** Before/after: keep a scan as a baseline, scan again, and see which links improved or got worse. |
| INS-9 | **Planned.** Link quality by area: number of devices, weakest link and number of routers per area. Devices without an area form their own group. |

Rules for INS-5 to INS-7 (INS-7 is planned):

- Every rule is a pure function with its own tests. There is no AI and no network request.
- Wording states likelihood ("probably"), never certainty.
- With no matching rule, the card says that it found no likely cause. It does not guess.
- Zigbee2MQTT reports a silent battery device as unavailable only after about a day by default, but a mains-powered one after minutes. When a router fails, the card therefore lists its battery devices as "possibly affected" until they are heard from again.

### Map data

| ID | Requirement |
|---|---|
| MAP-1 | The header shows when the map was last scanned, in the user's time format. |
| MAP-2 | **Scan** requests a new map. The button spins, the header says so, and the button is disabled until a new map arrives or 180 s have passed. |
| MAP-3 | After a timeout, a message says that no new map arrived. The old tree stays visible. |
| MAP-4 | The card never starts a scan on its own. A scan makes the Zigbee network less responsive for up to about two minutes. |
| MAP-5 | If routers did not answer the scan, the card says how many and marks each of them. This explains most entries under **No route reported**. |
| MAP-6 | With no map yet, the card explains what to do instead of showing an empty box. |
| MAP-7 | The last map survives a Home Assistant restart (with the map sensor). |
| MAP-8 | A map older than seven days is flagged. |
| MAP-9 | If the connection drops during a scan, the card says so and offers to scan again. With the map sensor, the result still arrives. |
| MAP-10 | If a router lists the same neighbour twice, its answer was incomplete. The card marks the router and names it under **No route reported**. It does not claim which devices belong to it. |

### Safety

| ID | Requirement |
|---|---|
| SAFE-1 | The card calls at most one Home Assistant action, to request a scan: `input_button.press` on the configured scan button, or `mqtt.publish` to `<base_topic>/bridge/request/networkmap` for administrators without the package. Everything else is read-only. |
| SAFE-2 | Device names are rendered as text, never as HTML. |
| SAFE-3 | By default the card makes no requests to third parties. The battery library (DET-2, planned) will be the only exception and need `battery_library: true`. There is no telemetry. |

### Accessibility

The target is [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA for the whole card, in every view and state, and for the visual editor as far as the card controls it. This is also the bar that [Home Assistant sets for itself](https://contributors.home-assistant.io/design/foundations/accessibility/). Level AAA applies only where a requirement says so.

**Open** means: not implemented or not proven yet. [accessibility.md](accessibility.md) lists the result for each WCAG criterion. Numbers in brackets are WCAG success criteria. Requirements marked *own rule* go beyond WCAG and Home Assistant's guidelines.

| ID | Status | Requirement |
|---|---|---|
| A11Y-1 | done | All functions work by keyboard with a visible focus. Expand buttons expose `aria-expanded` and name the device. |
| A11Y-2 | done | Touch targets are at least 44 × 44 px (2.5.5, AAA). Automated checks find no WCAG 2.2 AA violations in light and dark themes. |
| A11Y-3 | done | Animations, such as the sliding panel, respect `prefers-reduced-motion`. |
| A11Y-4 | done | Dialogs are native modal dialogs with a name. The page behind them cannot be reached by keyboard. A dialog never opens again by itself, and closes if the card leaves the page. |
| A11Y-5 | done | Every WCAG 2.2 criterion of level A and AA is met, or accessibility.md names the gap and its reason. "The automated check finds nothing" is not proof on its own. The automated check covers every state of the card, not only the list. |
| A11Y-6 | done | The focus follows the visual order, top to bottom (2.4.3), and Tab leaves the card again (2.1.2). If a focused control disappears, the focus moves to a control that is still there, never to the start of the page. |
| A11Y-7 | done | The focused control is never covered by other content, such as the bar at the bottom of the card (2.4.11). *Own rule:* it is fully visible, not only in part. |
| A11Y-8 | done | The focus indicator is at least 2 px thick and has a contrast of at least 3:1 to what is next to it (1.4.11). |
| A11Y-9 | done | Every dialog and panel has a role, a name and a visible close button (4.1.2). The focus moves into it when it opens and back to the control that opened it when it closes, unless the user chose to go elsewhere. Esc, the close button and a tap next to it close it. Closing never discards input. |
| A11Y-10 | done | Text has a contrast of at least 4.5:1, large text 3:1 (1.4.3). This includes faded and dimmed rows. |
| A11Y-11 | done | Icons with a meaning, the bars, borders of input fields and the look of states such as "on" have a contrast of at least 3:1 (1.4.11), including in faded and dimmed rows. Disabled controls are exempt. |
| A11Y-12 | done | Colour is never the only signal (1.4.1): a number, a text or a shape says the same. |
| A11Y-13 | done | With text at 200 %, by zoom or by larger text alone, nothing overlaps or gets cut off, and all functions stay usable (1.4.4). A name may end with "…" if the details show it in full. |
| A11Y-14 | done | At a width of 320 px, and at 320 × 256 px (400 % zoom on a small desktop screen), nothing scrolls sideways and all functions stay usable (1.4.10). This includes panels and dialogs. |
| A11Y-15 | done | With the text spacing of 1.4.12, nothing overlaps or gets cut off. The exception for names in A11Y-13 applies. |
| A11Y-16 | done | Screen readers learn about results without a change of focus (4.1.3): scan started, new map, scan failed, number of devices left by search and filters, no match, and the position among the matches. |
| A11Y-17 | done | Changes of live values, such as link quality or last seen, are never announced. |
| A11Y-18 | done | The structure is available without seeing it (1.3.1, 1.3.2): the title and groups are headings, devices are nested lists whose depth matches the tree, and reading order matches the visual order. |
| A11Y-19 | done | Every control has a role and a name that contains its visible text (2.5.3, 4.1.2). States that are visible are also exposed: expanded, selected, search match, filter on, scan running, warning. |
| A11Y-20 | done | Every input field has a visible label that does not disappear while typing (3.3.2). A placeholder is not a label. |
| A11Y-21 | done | With forced colours, such as the Windows contrast themes, bars, connector lines, states, focus and the edges of buttons and dialogs stay visible. *Own rule.* |
| A11Y-22 | done | If the card uses another language than the page, its content carries the right `lang` (3.1.2). All words of the card are then in that language. |

### Usability

These are our own rules. Where Home Assistant has a guideline, the rule links to it.

| ID | Status | Requirement |
|---|---|---|
| USE-1 | done | The card looks and behaves like Home Assistant: `ha-card`, Material Design Icons through `ha-icon`, sentence case, and [theme variables](https://contributors.home-assistant.io/design/foundations/color/) for every colour. Fixed colours are only fallbacks and the shade behind dialogs. |
| USE-2 | done | The card works with any theme, see [Themes](#themes). |
| USE-3 | done | The phone comes first: every function works at 320 px with one finger. Nothing is reachable by hover only, so whatever a tooltip says is also available by tapping or as text. |
| USE-4 | done | Without any option the card shows the map, or says what is missing. |
| USE-5 | done | [Empty](https://contributors.home-assistant.io/design/patterns/empty-states/), [loading](https://contributors.home-assistant.io/design/patterns/loading/) and [error](https://contributors.home-assistant.io/design/patterns/errors/) states say what is going on and, if the user can do something, what. The card never says "no map" while the map is still on its way. |
| USE-6 | done | Active search, filters, problem and selection are visible without opening a panel, and one control resets all of them. |
| USE-7 | done | Texts are short: a button label has at most 30 characters without inserted names and numbers, a sentence at most 20 words. Both languages. |
| USE-8 | done | The layout does not jump: new live values, opening a panel, selecting a device or collapsing a branch never move the control that was just used. |
| USE-9 | done | What an icon warns about can also be read as text in the details of the device. |

### Themes

Every theme for Home Assistant sets the same variables. The card supports themes through these variables only, never through the name of a theme. [themes.md](themes.md) lists them.

| ID | Status | Requirement |
|---|---|---|
| THEME-1 | done | Every colour comes from a theme variable or is mixed from them. Fixed colours are only fallbacks and the shade behind dialogs. |
| THEME-2 | done | If the colours of a theme have enough contrast to each other, so have those of the card: 4.5:1 for text, 3:1 for graphics. Checked in the default light and dark theme, in a theme with its own colours and in one with translucent cards. |
| THEME-3 | done | With translucent cards, as in "glass" themes, nothing shines through panels, dialogs, the selection bar and badges. The card itself stays translucent, as the theme intends. This also holds if the page colour is transparent. |
| THEME-4 | done | Panels and dialogs use `--ha-dialog-surface-background` if the theme sets it, otherwise the card colour, like the dialogs of Home Assistant. |
| THEME-5 | done | All text uses the font of the theme. Text sizes, and the round corners of buttons, panels and dialogs, are fixed on purpose: they belong to the layout that A11Y-13 to A11Y-15 check. |

### Language

| ID | Requirement |
|---|---|
| I18N-1 | English and German are included, with all visible texts and accessible names. This includes configuration errors, the card picker and the visual editor. Other languages fall back to English. |
| I18N-2 | Dates, relative times and numbers use the platform's `Intl` functions. |

### Performance

| ID | Requirement |
|---|---|
| PERF-1 | The tree is recalculated only when the map changes. Unrelated state changes cause no re-render. |
| PERF-2 | The tree for 200 devices is built in under 100 ms on the CI runner. **Planned:** the same limit for drawing it, in every layout. |
| PERF-3 | The bundle is at most 60 kB gzipped, including Lit. |

## 4. Configuration

```yaml
type: custom:zigbee-tree-card
```

No option is required.

| Option | Type | Default | Description |
|---|---|---|---|
| `entity` | string | detected | Zigbee2MQTT map sensor, for users without administrator rights |
| `scan_button` | string | `input_button.zigbee_map_scan` if it exists | Button that requests a scan |
| `title` | string | "Zigbee mesh" (translated) | Card title |
| `base_topic` | string | `zigbee2mqtt` | Zigbee2MQTT base topic, used by **Scan** |
| `show_scan` | boolean | `true` | Show the **Scan** button |
| `language` | string | from Home Assistant | Override the language |
| `battery_low` | number | `20` | Percentage at or below which a battery is low |
| `stale_after` | number | `25` | Hours until a device counts as stale |
| `thresholds.good` | number | `100` | Link quality from which a link is good |
| `thresholds.weak` | number | `30` | Link quality from which a link is weak; below is poor |

**Planned options.** The card ignores them today:

| Option | Type | Default | Description |
|---|---|---|---|
| `networks` | list | detected | `z2m`, `zha` or both |
| `view` | string | `list` | First layout: `list`, `tree` or `radial` |
| `height` | number or string | `auto` | Height of Tree and Radial in px, or `auto` |
| `wheel_zoom` | boolean | `true` | Mouse wheel zooms Tree and Radial |
| `battery_library` | boolean | `false` | Download battery types from the public Battery Notes library |

- All options are editable in the dashboard's visual editor.
- Invalid values (for example `weak` above `good`) raise a clear configuration error.
- `base_topic` rejects the MQTT wildcards `+` and `#`.

## 5. Link quality

| Level | Default range | Bars |
|---|---|---|
| Good | 100–255 | 3, or 4 from 150 |
| Weak | 30–99 | 2 |
| Poor | 1–29 | 1 |
| Unknown | no value, or 0 | 0 |

If `thresholds.good` is above 150, the fourth bar starts at that value. Link quality is not comparable between radio chips, so the thresholds are configurable and the documentation must say so.

The current link quality sensor wins over the value stored in the map. The map value is the fallback.

## 6. Acceptance for 1.0

- Every requirement above has at least one automated test that names its ID, or accessibility.md says why it cannot be tested.
- No accessibility or usability requirement is open without a reason in accessibility.md.
- Every row of the [feature comparison](comparison.md) is done or listed there as open.
- A new user gets from installation to a visible tree using only the README.
- The card has run for two weeks in the author's own home (35 devices) without a wrong parent caused by the card.
