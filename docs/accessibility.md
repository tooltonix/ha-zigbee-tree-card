# Accessibility

**Target:** WCAG 2.2 level AA for the whole card and, as far as the card controls it, its visual editor. The requirements are A11Y-* and USE-* in the [specification](spec.md#accessibility), the checks are described in [testing.md](testing.md#accessibility-and-usability).

This page does not claim conformance. It says what was checked, how, and what is known to be missing.

## Last check

| | |
|---|---|
| Date | 2026-12-30 |
| Checked | Version 0.5.0, then the same checks again after the fixes, which are in version 0.5.1 |
| Browser | Chromium only |
| States | List, collapsed, selected, search, filter, both panels, no match, details, scan running, timeout, scan failed, connection lost, old map, no map, first scan running, sensor not ready, no rights, unknown sensor, no live results, deep levels, the same faded, long names (`a11y/states.ts`) |
| axe | Each state in light and dark, on phone and desktop, in English and German, and once in a custom theme |
| Contrast of text and graphics | Each state in light, dark, a custom theme and one with translucent cards. The translucent theme and the measured text came with version 0.5.2 |
| Cut off or overlapping text | Each state at five sizes and text settings, in German, whose texts are longer |
| Screenshots | All states in the light theme before the fixes, a choice of ten after them, also dark, 200 % text, forced colours, 320 × 256 px and desktop |
| Visual editor | In a real Home Assistant 2026.12, both languages, both themes, phone and desktop |

**Kinds of check:**

- **axe:** automatic rules, `a11y/axe.spec.ts`. They find only part of the problems.
- **Keyboard:** tasks with real key presses, `a11y/keyboard.spec.ts`.
- **Tree:** the accessibility tree that Chromium hands to screen readers, and what its live regions announce, `a11y/reader.spec.ts` and `a11y/trees/`. This is **not** a test with a screen reader.
- **Measured:** colours, positions and overlaps in the rendered page, `a11y/looks.spec.ts`.
- **Looked at:** screenshots of the states, seen by the author of the change.
- **Read:** source code or texts, where there is nothing to run.

## Results

"Met" is about the card itself. "HA" means that Home Assistant is responsible for it. "Before" is what the audit found in version 0.5.0.

### Perceivable

| Criterion | Level | Result | Check and evidence | Before, and what was done |
|---|---|---|---|---|
| 1.1.1 Non-text Content | A | Met | Tree: every icon has a text next to it or in the name of its button, or is hidden. Test A11Y-19 | – |
| 1.2.1–1.2.5 Audio and video | A, AA | Not applicable | Read: there is no audio or video | – |
| 1.3.1 Info and Relationships | A | Met | Tree: headings, nested lists, terms and values. Test A11Y-18 compares every level with the tree | Lists got an explicit role, because Safari drops it for lists without markers. Not checked in Safari |
| 1.3.2 Meaningful Sequence | A | Met | Tree: snapshots in `a11y/trees/`. Keyboard: test A11Y-6 | – |
| 1.3.3 Sensory Characteristics | A | Met | Read: "at the top right" also names the button "Scan". Test USE-5 | – |
| 1.3.4 Orientation | AA | Met | Measured: all states work at 320 × 844 and 320 × 256 px. The styles ask only for the size, never the orientation | – |
| 1.3.5 Identify Input Purpose | AA | Not applicable | Read: no field is about the user | – |
| 1.4.1 Use of Color | A | Met | Test A11Y-12: every colour has a number, a text or a shape next to it | – |
| 1.4.2 Audio Control | A | Not applicable | Read: there is no sound | – |
| 1.4.3 Contrast (Minimum) | AA | Card: met. Editor: **violated by HA** | axe in every state, test A11Y-10. In the editor, see [known gaps](#known-gaps) | – |
| 1.4.4 Resize Text | AA | Met | Measured at 200 % text on phone and desktop, test A11Y-13. Looked at | **Violated:** lines overlapped, the bar at the bottom broke letter by letter. Relative line heights, and its buttons move to a second line |
| 1.4.5 Images of Text | AA | Met | Read: there are none | – |
| 1.4.10 Reflow | AA | Met | Measured at 320 px and 320 × 256 px, test A11Y-14. Looked at | **Violated:** at 320 × 256 px, a panel left 105 px for its content. Low windows now scroll the whole panel |
| 1.4.11 Non-text Contrast | AA | Met | Measured in every state in a light, a dark and a custom theme, test A11Y-11 | **Violated:** orange 1.96:1 on white, rings of active buttons from 1.66:1, faded bars from 1.37:1. Thin shapes now mix in some of the text colour, bars no longer fade |
| 1.4.12 Text Spacing | AA | Met | Measured, test A11Y-15 | – |
| 1.4.13 Content on Hover or Focus | AA | Not applicable | Read: only `title` tooltips of the browser. Test USE-3: they never say anything that is not available elsewhere | – |

### Operable

| Criterion | Level | Result | Check and evidence | Before, and what was done |
|---|---|---|---|---|
| 2.1.1 Keyboard | A | Met | Keyboard: a task from start to end, test A11Y-1. Editor: `e2e/editor.spec.ts` | – |
| 2.1.2 No Keyboard Trap | A | Met | Keyboard: Tab leaves the card, Esc leaves every dialog. Tests A11Y-6 and A11Y-9 | – |
| 2.1.4 Character Key Shortcuts | A | Not applicable | Read: the only shortcut is Esc | – |
| 2.2.1 Timing Adjustable | A | Not applicable | Read: nothing the user does has a time limit. The card stops waiting for a scan after 3 minutes, which loses nothing | – |
| 2.2.2 Pause, Stop, Hide | A | Met | Read: the only lasting animation is the scan icon, which the user starts. Test A11Y-3: it stops with reduced motion. Values change at most once a minute without an action or new data | – |
| 2.3.1 Three Flashes | A | Met | Read: nothing flashes | – |
| 2.4.1 Bypass Blocks | A | HA | Read: concerns the page. The card has a heading | – |
| 2.4.2 Page Titled | A | HA | Read: concerns the page | – |
| 2.4.3 Focus Order | A | Met | Keyboard: order equals position, test A11Y-6 | **Violated:** the focus went back to the start of the page after Clear, after switching off a filter with no devices left, and if a device or the Scan button disappeared, also while the details of the device were open. It now moves to the nearest sensible control |
| 2.4.4 Link Purpose | A | Not applicable | Read: there are no links | – |
| 2.4.5 Multiple Ways | AA | HA | Read: concerns sets of pages | – |
| 2.4.6 Headings and Labels | AA | Met | Tree and texts, read. Tests A11Y-20 and USE-7 | "2 hops max." read like a limit and is now "Most hops (2)" |
| 2.4.7 Focus Visible | AA | Met | Measured: pixels that change with the focus, test A11Y-8 | **Violated:** the ring was the same as that of active buttons and fields. It is now outside of them |
| 2.4.11 Focus Not Obscured (Minimum) | AA | Met | Keyboard: test A11Y-7 on phone and at 320 × 256 px, forwards and backwards, with a stand-in for the header of Home Assistant | **Violated:** rows were hidden behind the bar at the bottom, and controls behind the header of Home Assistant. They scroll into view, and in low windows the bar does not stick |
| 2.5.1 Pointer Gestures | A | Met | Read: there are only taps and scrolling | – |
| 2.5.2 Pointer Cancellation | A | Met | Read: everything reacts to `click`. A tap next to a panel must also begin there | – |
| 2.5.3 Label in Name | A | Met | Tree: test A11Y-19 | – |
| 2.5.4 Motion Actuation | A | Not applicable | Read: there is none | – |
| 2.5.7 Dragging Movements | AA | Not applicable | Read: there is none | – |
| 2.5.8 Target Size (Minimum) | AA | Met | Measured: 44 × 44 px, which is level AAA. Test A11Y-2 | – |

### Understandable

| Criterion | Level | Result | Check and evidence | Before, and what was done |
|---|---|---|---|---|
| 3.1.1 Language of Page | A | HA | Read: concerns the page | – |
| 3.1.2 Language of Parts | AA | Met | Tree and texts: test A11Y-22 | **Violated:** no `lang`, dates in a second language if there is no translation, configuration errors in English only. All fixed |
| 3.2.1 On Focus | A | Met | Keyboard: the tests tab through every control, and nothing opens | – |
| 3.2.2 On Input | A | Met | Keyboard: search and filters change the list only, the focus stays. Tests A11Y-9 and USE-8 | – |
| 3.2.3 Consistent Navigation | AA | HA | Read: concerns sets of pages | – |
| 3.2.4 Consistent Identification | AA | Met | Texts, read: the same function has the same name | The German texts used two words for "area" |
| 3.2.6 Consistent Help | A | HA | Read: concerns sets of pages | – |
| 3.3.1 Error Identification | A | Met | Editor: `e2e/editor.spec.ts` enters a wrong value | – |
| 3.3.2 Labels or Instructions | A | Met | Tests A11Y-20, card and editor | **Violated:** the search had only a placeholder. It has a visible label now |
| 3.3.3 Error Suggestion | AA | Met | Texts, read: every configuration error names the field and what it accepts | – |
| 3.3.4 Error Prevention | AA | Not applicable | Read: no legal, financial or stored data | – |
| 3.3.7 Redundant Entry | A | Not applicable | Read: nothing is asked twice. Closing a panel keeps the input, test A11Y-9 | – |
| 3.3.8 Accessible Authentication | AA | HA | Read: the card has no login | – |

### Robust

| Criterion | Level | Result | Check and evidence | Before, and what was done |
|---|---|---|---|---|
| 4.1.2 Name, Role, Value | A | Met | Tree and axe: tests A11Y-9 and A11Y-19 | **Violated:** the selected device and search matches were only visible. They are exposed now. An open section of the editor form referred to a missing element, so the card uses plain fields |
| 4.1.3 Status Messages | AA | Met | Tree: what live regions announce, test A11Y-16. Live values stay silent, test A11Y-17 | **Violated:** scan started, new map, no match, position among the matches and reset were silent, and with an open dialog the end of a scan too. All of them are announced now, with and without a dialog |

WCAG 2.2 no longer contains 4.1.1.

### Own rules

| Rule | Before, and what was done |
|---|---|
| A11Y-21 Forced colours | Bars, edges and the state of buttons vanished. They stay now. Simulated in Chromium, not checked on Windows |
| USE-5 Messages | "No map yet" also appeared if the sensor was not ready or the first scan was running. Timeout, old map, missing MQTT and filters without a result did not say what to do. A card with a wrong sensor kept the map of the one before |
| USE-9 Warning icons | The details did not say "Unavailable", "Not seen for a long time" or "No answer" |
| USE-2, THEME-3 Themes | Up to version 0.5.1: with translucent cards the page shone through panels, dialogs and the selection bar, and the numbers on the round buttons were hardly visible. Opaque colours lie below them now |
| USE-1, USE-3, USE-4, USE-6 to USE-8 | Nothing found |

Tasks that were played through: find out why a sensor is unavailable, find a device by name, scan for the first time, and recover from a scan that fails. Each works without a detour.

## Known gaps

- **Not tested with real screen readers** (NVDA, JAWS, VoiceOver, TalkBack), voice control, switch devices or a real high contrast mode. Not verifiable with the means of this project. Nobody should conclude that they work.
- **Only Chromium was used.** Firefox and Safari were not checked.
- **Visual editor, 1.4.3:** in the default dark theme, the labels inside the text fields of Home Assistant have a contrast of 4.34:1 instead of 4.5:1. The fields and their colours belong to Home Assistant. axe checks the editor in the light theme only, so that nothing has to be ignored.
- **Themes, 1.4.3 and 1.4.11:** the card uses the colours of the theme. If they are too weak against each other, so is the card. With translucent cards, the contrast of the list also depends on the wallpaper behind the card.
- **Truncated names:** a long name ends with "…" after two lines. The details show it in full.
- **Decoration below 3:1:** the vertical guide lines and the unlit bars. The indent and the level for screen readers say the same. Below the fourth level, where the indent stops, the way in the details shows it.
- **Close button:** it is at the top right of panels and dialogs. Home Assistant puts it at the top left.
