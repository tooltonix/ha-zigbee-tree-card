# Themes

The card follows the active theme of Home Assistant, with no option to set. The requirements are in the [specification](spec.md#themes).

## What to expect

| Theme | Result |
|---|---|
| Default, light and dark | Works, checked automatically in every state |
| Own colours, opaque cards | Works, checked with an invented theme |
| Translucent cards ("glass") | Works, checked with an invented theme. The list is as readable as the wallpaper behind the card allows |
| Weak contrast | The card strengthens the accent and warning colours a little. Everything else is as weak as in the theme |
| Own corners and text sizes | The frame of the card and the font follow the theme. Text sizes and the corners of buttons, panels and dialogs do not |

The checks use invented themes with typical values. Published themes were not tested one by one.

## Variables

| Variable | Used for |
|---|---|
| `--primary-text-color` | Text, icons, background of the badges |
| `--secondary-text-color` | Secondary text, borders of input fields, faded rows |
| `--primary-color` | Icon and button backgrounds, focus, active state |
| `--card-background-color` | Selection bar, level numbers, input fields, panels and dialogs |
| `--ha-dialog-surface-background` | Panels and dialogs, instead of the card colour |
| `--primary-background-color` | Below translucent colours, text of the badges |
| `--divider-color` | Lines, borders, unlit bars |
| `--success-color`, `--warning-color`, `--error-color` | Link quality, battery, warnings |

The frame around the card is `ha-card` of Home Assistant, which has variables of its own, such as `--ha-card-background` and `--ha-card-border-radius`.

## Translucent colours

What lies on top of something else has three layers: the card or dialog colour of the theme, the page colour, and `Canvas`, the opaque background of the browser. With an opaque theme only the first one is visible. New elements of this kind use `--ztc-surface` or `--ztc-dialog`, see `src/zigbee-tree-card.ts`.

The dialog and card colours have to be colours. If a theme sets a gradient or an image there, panels and dialogs show `Canvas`.
