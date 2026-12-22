# Alpi Maps redesign — v8 (Liquid Glass · Material 3 Expressive)

Everything needed to implement the redesign and compare it with the running app. **Design only: the
app code has not been changed.** Nothing here is wired to the build.

| File | What |
| --- | --- |
| [`screens/`](screens) | One image per screen. Each shows, left to right: iOS light, iOS dark, Android light, Android dark, E-ink. Map backgrounds are sample renders. |
| [`SCREENS.md`](SCREENS.md) | Which image matches which screen/component in `app/`, and what changes there. |
| [`MAP-AND-NAVIGATION.md`](MAP-AND-NAVIGATION.md) | Map buttons (search, menu, tools, locate capsule), their states, buttons under a bottom sheet, and the navigation layout. Read this before touching `Map.svelte` or `MapScrollingWidgets.svelte`. |
| [`COMPONENTS.md`](COMPONENTS.md) | Specs per component, per platform (sizes, radii, colours, states). |
| [`tokens.json`](tokens.json) | The colour, radius and font tokens per platform and mode, as the mockups use them. |
| [`UX-RULES.md`](UX-RULES.md) | 19 interaction and layout rules the screens follow. |
| [`gestures-tutorial.md`](gestures-tutorial.md) | The gestures overlay that replaces the tutorial, and every gesture per screen from the current registry. |
| [`reference-source/`](reference-source) | The mockup generator: `tok.py`, `ds.py`, `screens12.py` (map controls), `screens13.py` (main menu). HTML/CSS in Python, **not app code**. Use only to read exact values. |

## Start here (agent implementing a screen)

1. Find the screen in [`SCREENS.md`](SCREENS.md): it names the image and the likely files in `app/`.
2. Open the image in [`screens/`](screens) (iOS light/dark, Android light/dark, E-ink side by side). Compare it with the running screen.
3. Read the spec that covers it: [`MAP-AND-NAVIGATION.md`](MAP-AND-NAVIGATION.md) for the map, its buttons, the main menu and navigation; [`COMPONENTS.md`](COMPONENTS.md) for a control; [`UX-RULES.md`](UX-RULES.md) for layout rules; [`tokens.json`](tokens.json) for colours; [`gestures-tutorial.md`](gestures-tutorial.md) when a gesture changes (the registry and the `gesture_<id>_*` strings in `en.json` + `fr.json` move with it).
4. The images are the target look, **the app code is the truth for behaviour**: the design changes how things look and where they sit, not what they do. Where they disagree on a feature, keep the code's behaviour and say so.
5. Restyle the shared building blocks first (list in `SCREENS.md`), then screens. The generator in `reference-source/` is HTML/CSS: read it for exact numbers, never copy it.

The design boards also exist online as an artifact, which agents cannot open: this folder is the copy to work from. If this folder and the artifact ever disagree, ask the user.

## The direction in one paragraph

Keep **each platform's own look**. iOS: Liquid Glass only on what floats over content (map buttons,
search bar, bottom sheet, menus/popovers, tab bar); lists, switches, sliders and segmented controls
stay the system's own plain controls. Android: Material 3 Expressive: more colour (primary + warm
tertiary + mint secondary), rounder shapes, bold type, the extra-small expressive slider, wavy
progress, connected button groups, a selected button that morphs from pill to rounded square.
E-ink is unchanged from the current app: black/white, outlined, no alpha, no motion.

## Decisions already taken with the user (do not reopen)

- **Use the system's material.** On iOS, use the real glass the OS provides (UIKit/SwiftUI glass
  effect), not a custom blur/shadow. The mockups draw glass with CSS only to show intent: a thin lit
  rim, a soft shadow, the main action tinted. **Do not copy the CSS shadows/gradients.** iOS 27 lets the
  user change glass transparency, so every glass surface must stay readable from opaque to clear.
- **iOS controls stay native**: `UISwitch` (green), `UISlider` (thin tinted track, round white thumb),
  segmented control (plain track, white selected pill). Grouped lists are plain system cards.
- **Android slider is the M3 Expressive extra-small one** (16 px track, 4 px handle bar with a gap, end
  stop dot), not a fat custom one.
- **No gradient page backgrounds.** Screens use the flat surface colour on both platforms. The
  coloured backdrop in the overview board exists only to show what glass does.
- **Glass stays neutral.** Floating glass is the system's neutral glass (no blue tint, no coloured glow).
  Only the one prominent action per surface is tinted (locate on the map, the main button of a sheet).
  Apple's guidance is to tint only primary actions. *Applied in this version, waiting for the user's OK.*
- **The gestures tutorial is dropped.** One mechanism replaces it: *Main menu → Gestures on this screen*
  (badges on the real controls). See `gestures-tutorial.md`.
- **Search is a button, not a field.** Round search button top left, main menu `⋮` top right, nothing between them (search opens full screen anyway).
- **No looping animation** anywhere on the map (battery). The watching pulse plays three times at the start and stops.
- **Map buttons stay on route/place sheets**: top bar and tools bar stay, list/layers/locate ride just above the sheet and only fade out when the sheet is dragged high enough to cover them.
- **Navigation keeps the map's tools bar** (left, under the banner) next to its own rail (right).
- **Main menu** (`⋮`, top right): quick switches, tools tiles, one short list, Settings and Gestures. See `MAP-AND-NAVIGATION.md` and `screens/main-menu.jpg`.
- **Route page** is the full page: lens control on the profile, the departure ("When") widget with its states,
  one card per feature. Images `rp`, `rpo`, `rpl`, `rpp`.
- Apply to **today's layout and features**; the design invents no new features, except the ones marked
  as proposals in `SCREENS.md`.

## Open questions (waiting on the user)

- **Navigation buttons.** The user asked for "the right buttons bar" to stay in navigation. Drawn as: map tools bar on the left, navigation rail on the right. If the user meant the locate capsule, directions and heading-up buttons instead, those move to the right under the rail. Not confirmed yet.

## Caveats

- Mockup fonts are Inter (iOS) and Roboto Flex (Android) stand-ins for SF and Roboto. Use the platform fonts.
- The renders were checked in my own preview, not on a device. iOS control dimensions are the familiar
  system proportions, not measured from iOS 26/27. Verify on a real device.
- Sample text and numbers on screens are made up by the designer.
- The older v3–v7 designs are not part of this folder. Rules are carried over from v7 (rule 19 is rewritten for the overlay).
