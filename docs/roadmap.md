# Roadmap

Each version is usable on its own. Version 1.0 covers the [reference card](comparison.md) completely.

## Milestone 0 – Prove the risky parts

- [x] Read real Zigbee2MQTT responses with the card's parser (2.14.4, three scans)
- [ ] Run the map package against a real Zigbee2MQTT
- [x] Check which registry data a non-admin user receives: devices and entities in full
- [x] Check that a non-admin user can call `mqtt.publish`: no, a button and an automation work instead
- [x] Confirm identification of link quality and last seen: by `unique_id`
- [x] Fix the link cost table using real maps
- [x] Update the spec and ADRs with the results so far

## 0.1 – List

- [x] Project setup, CI
- [x] Zigbee2MQTT with and without the map sensor
- [x] List with battery, last seen and link quality; collapsing; scan with all states
- [x] Failed-router hint, old-map warning
- [x] English and German
- [x] Visual editor and accessibility checks in Home Assistant
- [x] End-to-end tests in CI
- [x] README, demo on GitHub Pages
- [x] Installed as a custom repository from the release

## 0.2 – Find and explain problems

- [x] Mark a router whose answer contains duplicates as incomplete: it explains devices under **No route reported**
- [x] Search and filters
- [x] Path highlighting
- [x] Device details, with the last known battery level
- [x] Problem summary
- [x] Diagnosis in plain language
- [x] Failed router as the likely cause

## 0.3 – Filters for everyday use

- [x] Filters by area and kind of device
- [x] Numbers on smaller filter chips, shorter labels for problems
- [x] Temperature and humidity in the device details

## 0.4 – Clearer filters

- [x] Areas and device types as chips in front of the other filters
- [x] Numbers that count with the active filters

## 0.5 – Panels for problems and filters

- [x] Round buttons for problems, scan and filters in the header
- [x] Panels from the right for problems and for search with all filters
- [x] Closing a panel keeps search and filters

## 0.6 – Way as a tree

- [x] The details show the way to the coordinator as a small tree, from the coordinator down to the device
- [x] No number for deep levels in the list any more
- [x] A funnel for the filter button

## Accessibility and usability

- [x] Requirements in the specification, rules for contributions
- [x] Audit against every criterion of WCAG 2.2 A and AA, in all states of the card
- [x] Fix what the audit finds, with tests that run in CI

## Default catalog

The Marketplace takes its list from [hacs/default](https://github.com/hacs/default). The application comes before 1.0, because its review can take months.

- [x] Bring code, documentation and project files up to the requirements
- [ ] Release a version with these changes, after a successful check with `hacs/action`
- [ ] Apply for the default catalog
- [ ] After the card is accepted, the installation gets simpler, because adding it as a custom repository is no longer needed, and neither is a GitHub account. Remove those steps from the README; searching in the Marketplace is enough.

The next milestones have no version number yet, so that smaller releases fit in between.

## Big screen

- [ ] Tree and Radial layouts
- [ ] Zoom, pan, fit to view, panel height

## ZHA and batteries

- [ ] ZHA source with real routes, network switch
- [ ] Battery types

## Insights

- [ ] Changes since the previous scan (storage of the previous map: own ADR)
- [ ] Router impact
- [ ] Anonymised export

## Improve the mesh

- [ ] Suggestions for weak spots
- [ ] Before/after comparison
- [ ] Link quality by area

## 1.0

- [ ] No open accessibility or usability requirement without a documented reason
- [ ] Two weeks of use at home, replacing the original card
- [ ] Feedback from at least three other installations, one of them with ZHA

## Later

- Check the link cost table against real routing tables (scan with `routes: true`)
- Blueprints for notifications
- Firmware updates shown at the device
- Zigbee channel and possible overlap with Wi-Fi
- Pinned devices
- Compact status card for an overview dashboard
- Thread and Z-Wave

## Definition of done

A change is done when its tests name the requirement, CI is green, the documentation is updated and both languages are complete. A change to the interface also passes the accessibility checks, was looked at in a browser in the states it touches, and leaves [accessibility.md](accessibility.md) correct.
