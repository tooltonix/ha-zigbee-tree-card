# Feature comparison

Reference: [Thoky81/ha-zigbee-mesh-card](https://github.com/Thoky81/ha-zigbee-mesh-card), README as read on 2026-12-28. It was not installed or tested. The goal for 1.0 is that its users would miss nothing.

We implement from described behaviour, not from its source. It is MIT-licensed; should code ever be reused, its copyright notice must be kept.

| Feature of the reference card | Here | Version |
|---|---|---|
| Indented list with link quality and battery | LAY-1 | 0.1 |
| Horizontal tree | LAY-2 | Big screen |
| Radial layout | LAY-3 | Big screen |
| Layout switch, remembered per browser | LAY-4 | Big screen |
| Zoom, pan, fit to view | LAY-5 | Big screen |
| Fills a panel view, configurable height | LAY-6 | Big screen |
| Zigbee2MQTT | SRC-1 | 0.1 |
| ZHA, network switch in the header | SRC-3, SRC-4 | ZHA and batteries |
| Search by name, area, model | FIND-1 | 0.2 |
| Search by battery type | FIND-1, DET-2 | ZHA and batteries |
| Highlight the route to the coordinator | FIND-2 | 0.2 |
| Filters | FIND-3 | 0.2 |
| Device details | DET-1 | 0.2 |
| Battery types | DET-2 | ZHA and batteries |
| Last known battery level of unavailable devices | DET-3 | 0.2 |
| Live availability and battery | ROW-2, ROW-4 | 0.1 |
| Keyboard control | A11Y-1 | 0.1 |
| Warning about an old scan | MAP-8 | 0.1 |
| Languages | I18N-1 | 0.1 (English, German) |
| Browser demo | Roadmap | 0.1 |

A name instead of a number means: planned, not available yet. See the [roadmap](roadmap.md).

## What this card adds

| Addition | Here | Version |
|---|---|---|
| Works for users without administrator rights (Zigbee2MQTT) | SRC-2 | 0.1 |
| The map is shared by all devices and survives a restart | SRC-2, MAP-7 | 0.1 |
| Names the routers that did not answer the scan | MAP-5 | 0.1 |
| Last seen in every row | ROW-1 | 0.1 |
| Works fully offline by default | SAFE-3 | 0.1 |
| Problem summary | INS-1 | 0.2 |
| Plain-language diagnosis with a next step | INS-5 | 0.2 |
| One entry for a failed router instead of many warnings | INS-6 | 0.2 |
| Changes since the previous scan | INS-2 | Insights |
| "What hangs on this router?" | INS-3 | Insights |
| Anonymised map export for bug reports | INS-4 | Insights |
| Suggestions for weak spots | INS-7 | Improve the mesh |
| Before/after comparison of scans | INS-8 | Improve the mesh |
| Link quality by area | INS-9 | Improve the mesh |
| Documented accessibility target, tested against real Home Assistant | A11Y-2, testing.md | 0.1 |

Czech and Slovak are the only features of the reference card without a date. They need a native speaker, and contributions are welcome.
