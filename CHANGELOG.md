# Changelog

## [0.6.0](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.5...v0.6.0) (2026-12-30)

The details show the whole way to the coordinator as a small tree now, with the coordinator at the top and the device at the bottom. The small number on the symbol of devices far down in the tree is gone, because it looked like a warning. The button for search and filters shows a funnel.


### Features

* show the way to the coordinator as a tree, from the coordinator down to the device ([#45](https://github.com/tooltonix/ha-zigbee-tree-card/issues/45)) ([72fb634](https://github.com/tooltonix/ha-zigbee-tree-card/commit/72fb634a0cc6d84c67ee52f8e966b4ba9eed19a4))

## [0.5.5](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.4...v0.5.5) (2026-12-30)

The small number of a deep level is readable again in faded and offline rows. It was too pale in some themes.


### Bug Fixes

* keep the number of a deep level readable in faded and offline rows ([#43](https://github.com/tooltonix/ha-zigbee-tree-card/issues/43)) ([78ecbbe](https://github.com/tooltonix/ha-zigbee-tree-card/commit/78ecbbe459251a368a97b849c817fa880a83daf1))

## [0.5.4](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.3...v0.5.4) (2026-12-30)

The page behind an open dialog no longer scrolls.


### Bug Fixes

* keep the page behind a dialog from scrolling ([#41](https://github.com/tooltonix/ha-zigbee-tree-card/issues/41)) ([ab782e8](https://github.com/tooltonix/ha-zigbee-tree-card/commit/ab782e804e414a012540657f2a76ef869e3714c9))

## [0.5.3](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.2...v0.5.3) (2026-12-30)

Two small fixes: unavailable filters show clearly that they have the focus, and details that are reopened right after closing stay open.


### Bug Fixes

* keep the focus outline of unavailable filters visible and reopened details open ([#39](https://github.com/tooltonix/ha-zigbee-tree-card/issues/39)) ([6aca122](https://github.com/tooltonix/ha-zigbee-tree-card/commit/6aca122e6886468935a96dbc0520e3bda7380f90))

## [0.5.2](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.1...v0.5.2) (2026-12-30)


### Bug Fixes

* give the map package a file name that Home Assistant accepts ([b2ad18a](https://github.com/tooltonix/ha-zigbee-tree-card/commit/b2ad18aecd729908f3bb527c3d33089ccf00bf1e))
* ignore damaged maps and impossible times ([b2ad18a](https://github.com/tooltonix/ha-zigbee-tree-card/commit/b2ad18aecd729908f3bb527c3d33089ccf00bf1e))
* keep panels and badges readable in translucent themes ([#35](https://github.com/tooltonix/ha-zigbee-tree-card/issues/35)) ([d33ae87](https://github.com/tooltonix/ha-zigbee-tree-card/commit/d33ae87c74e9855f766ad6670cbe1ee7db2410d3))
* ship the licence of Lit with the card ([b2ad18a](https://github.com/tooltonix/ha-zigbee-tree-card/commit/b2ad18aecd729908f3bb527c3d33089ccf00bf1e))

## [0.5.1](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.5.0...v0.5.1) (2026-12-30)


### Bug Fixes

* centre the number on the round buttons ([#31](https://github.com/tooltonix/ha-zigbee-tree-card/issues/31)) ([340bca0](https://github.com/tooltonix/ha-zigbee-tree-card/commit/340bca01fd63dcadf4aafdb6024b1401174381e1))
* close the gaps found by the accessibility audit ([#34](https://github.com/tooltonix/ha-zigbee-tree-card/issues/34)) ([cea2d5e](https://github.com/tooltonix/ha-zigbee-tree-card/commit/cea2d5e21ad07b903483110a8ad178487f75b0b8))

## [0.5.0](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.4.1...v0.5.0) (2026-12-30)


### Features

* open problems and filters in panels from the right ([#29](https://github.com/tooltonix/ha-zigbee-tree-card/issues/29)) ([b5e45dd](https://github.com/tooltonix/ha-zigbee-tree-card/commit/b5e45dd0700f514495d12f7cea392db5483f824b))

## [0.4.1](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.4.0...v0.4.1) (2026-12-29)


### Bug Fixes

* stale warnings, live values, details dialog and reconnects ([#27](https://github.com/tooltonix/ha-zigbee-tree-card/issues/27)) ([1a233ea](https://github.com/tooltonix/ha-zigbee-tree-card/commit/1a233eaa327f5b43f21b099694f57710abe372a0))

## [0.4.0](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.3.0...v0.4.0) (2026-12-29)


### Features

* count with the active filters ([#25](https://github.com/tooltonix/ha-zigbee-tree-card/issues/25)) ([d4acc3e](https://github.com/tooltonix/ha-zigbee-tree-card/commit/d4acc3ec6ecda1f8c6ca9331bf3f685e813b83e3))
* make the area and device type dropdowns as small as the chips ([#24](https://github.com/tooltonix/ha-zigbee-tree-card/issues/24)) ([3ed83ea](https://github.com/tooltonix/ha-zigbee-tree-card/commit/3ed83ea74ea30790df01381ec9ac983ee6804fe8))

## [0.3.0](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.2.0...v0.3.0) (2026-12-29)


### Features

* filter by area and kind of device ([#20](https://github.com/tooltonix/ha-zigbee-tree-card/issues/20)) ([bc02c41](https://github.com/tooltonix/ha-zigbee-tree-card/commit/bc02c41b0aef943f18d6cc0327efc9e811aaa6e5))
* shorten the labels of the problem chips ([#21](https://github.com/tooltonix/ha-zigbee-tree-card/issues/21)) ([61e7a30](https://github.com/tooltonix/ha-zigbee-tree-card/commit/61e7a3070674ee4f0431caed1626e347ea980b0a))
* show numbers on smaller filter chips ([#18](https://github.com/tooltonix/ha-zigbee-tree-card/issues/18)) ([c886783](https://github.com/tooltonix/ha-zigbee-tree-card/commit/c88678328033b9d225a89306ee2a8b513659a4bf))


### Bug Fixes

* represent climate sensors by temperature and humidity ([#19](https://github.com/tooltonix/ha-zigbee-tree-card/issues/19)) ([cb789fa](https://github.com/tooltonix/ha-zigbee-tree-card/commit/cb789fa71bff7e8386dc43cb1801e15243414c6e))

## [0.2.0](https://github.com/tooltonix/ha-zigbee-tree-card/compare/v0.1.0...v0.2.0) (2026-12-29)


### Features

* explain problems with a likely cause and a next step ([#14](https://github.com/tooltonix/ha-zigbee-tree-card/issues/14)) ([f7ee0c6](https://github.com/tooltonix/ha-zigbee-tree-card/commit/f7ee0c68dbb1647310a05f1292837484aca7d769))
* mark routers that answered only in part ([#12](https://github.com/tooltonix/ha-zigbee-tree-card/issues/12)) ([935b164](https://github.com/tooltonix/ha-zigbee-tree-card/commit/935b1648b6f808738f1a7d5ba08b2f019d0f64f8))
* search the mesh and filter the tree ([#17](https://github.com/tooltonix/ha-zigbee-tree-card/issues/17)) ([e883628](https://github.com/tooltonix/ha-zigbee-tree-card/commit/e8836280846898d71d2711f974a6eb6bccca2042))
* show device details and the path to the coordinator ([#16](https://github.com/tooltonix/ha-zigbee-tree-card/issues/16)) ([3f27785](https://github.com/tooltonix/ha-zigbee-tree-card/commit/3f27785937203c85f044af13bef8889462f2e537))
* summarise problems at the top of the card ([#13](https://github.com/tooltonix/ha-zigbee-tree-card/issues/13)) ([3f9db9f](https://github.com/tooltonix/ha-zigbee-tree-card/commit/3f9db9f8a16d7708855c24180996854f49fb3283))

## 0.1.0 (2026-12-29)


### Features

* add list card with scan, live values and translations ([940aaca](https://github.com/tooltonix/ha-zigbee-tree-card/commit/940aaca8a20a18744e367763ced6d35aa6e80ddb))
* add project setup, Zigbee2MQTT source and tree model ([9bb9a28](https://github.com/tooltonix/ha-zigbee-tree-card/commit/9bb9a287c1d6fa2aa200e34d5dc5e46b3bf9a6d7))
* settle the link cost table with real maps ([0f4afaf](https://github.com/tooltonix/ha-zigbee-tree-card/commit/0f4afaf0523ccf39397ba5f83979e83a7c25ce61))
* show the kind of device and colour batteries by level ([#8](https://github.com/tooltonix/ha-zigbee-tree-card/issues/8)) ([20f0cf3](https://github.com/tooltonix/ha-zigbee-tree-card/commit/20f0cf309f5a27b6fc531915b1a1318b6901b711))


### Bug Fixes

* keep deep levels readable on narrow phones ([#9](https://github.com/tooltonix/ha-zigbee-tree-card/issues/9)) ([4d24ed2](https://github.com/tooltonix/ha-zigbee-tree-card/commit/4d24ed259b32b89d06a3b58aea4d7279c878142a))
