# `components/ui` — the controls of the v8 design

Spec: [`docs/design/redesign-v8`](../../../docs/design/redesign-v8) (`COMPONENTS.md`, `UX-RULES.md`, `tokens.json`).
One place per concern, so a new screen is assembled, not styled.

| Layer | Where | Owns |
| --- | --- | --- |
| Palette | `themes/default.json` (iOS), `App_Resources/Android/.../colors.xml` + `values-night` | every colour, as `--color*` css variables at runtime |
| Native Android styles | `App_Resources/Android/.../m3e_styles.xml`, `themes.xml` | Material 3 Expressive look of the native views the ns plugins inflate (buttons, slider). Wavy progress is the plugin's `wavy` |
| Css | `styles/_controls.scss` | shapes, sizes, states, per platform: `.ns-ios`, `.ns-android`, `.ns-eink` |
| Components | `components/ui/*.svelte` | which class and which state, and the behaviour |

A component never reads the colors store to paint itself: it picks classes, the css reads the variables.

## Components

| Component | For | Notes |
| --- | --- | --- |
| `Surface` | `card`, `floating`, `sheet` | `floating` is the system glass on iOS 26+ (`isGlass`), the container fill elsewhere. `shape` `round` / `capsule`. The glass is a static material unless `interactive` (iOS 26: the surface is one system glass `mdbutton` under its content, so it reacts to touch like the system's buttons and its lift is not clipped; the content must then take no touch, `onTap` / `onLongPress` are the surface's, see the locate capsule). `sheet` is docked to the bottom, or with `edge="top"` hangs from the top (a panel: radius at the bottom only); `getView()` gives its view, `onLayoutChanged` tells its host |
| `Button` | `filled` `tonal` `outline` `text` `danger`, `size` | iOS 26: every kind is the system's `mdbutton` (filled `prominentGlass`, tonal and danger `glass` tinted by the css background, outline the thin `glass`, text `plain`): the css colour is its words, the touch effect is the system's (it works inside the sheets). Elsewhere a label (on Android a sheet's pan gesture swallows native button touches). `disabled` dims, never hides. `iconColor`: the glyph in another colour than the words |
| `RoundButton` | icon buttons: map (44), bar (40), compact (32), large (48) | iOS 26+: a system glass `mdbutton` (`glass`, `prominentGlass`), with the system's touch effect, floating or not (`selected`, `tonal` and `prominent` tint it through the css background). Elsewhere `floating` puts it on a `Surface`. `rotation`. `plain`: the glyph alone (a row's button), no glass on iOS |
| `FloatingCard` | a card over the map, as wide as its page: the results pager | The shell only (`Surface` floating, radius 28, 14 padding, `onTap`): the content is the slot, its height the caller's. The place card is `search/PlaceCard.svelte` |
| `PinnedMap` | a page with a map: item info (`items/ItemInfo.svelte`) and the route page (`routeFeatures/page/RoutePage.svelte`) | The map is pinned under the bar, only the content under it (the default slot: a scrollview) scrolls. `slot="map"` is the map view, `slot="buttons"` adds buttons under the first one, `slot="overlay"` is drawn over the map (the train page's card: give a `Surface` `rows="auto"`, a star row fills the map). The first button takes the map to the whole page (`expanded`, bindable: the content steps aside) and back; with `onMainMap` set, a second one hands the page's item over to the main map. `hidden` folds the map away (the route page does it with the When panel open). `height`: 120 for a place, 176 for a route. The root does not overflow the safe area on iOS, so the map starts under the bar, not behind it. Titles of such a bar: `ui-bar-title` / `ui-bar-subtitle` |
| `Segmented` | two to four short choices | value + `onChange`, no store. The native bar (`ui-segmentedbar`): iOS segmented control, Android connected button group (M3 Expressive: the theme styles `Widget.App.ConnectedButton` in `m3e_styles.xml`, which the plugin takes through `materialButtonOutlinedStyle`) |
| `SettingsSheet` | the docked sheet of the settings of a view: peak finder, map options, 3D terrain, navigation | optional header (`title`, `subtitle`, `icon`, `onClose`), `tabs` + `selected` + `onSelect`, optional `toggles`, then the default slot for the sections (a collectionview). Tabs and switches stay pinned. No `title` = no header. The handle is the host's |
| `PageStack` + `PageHeader` | pages that slide inside one sheet (COMPONENTS.md, "Sheet with pages"): `layers/LayersSheet.svelte` | `PageStack`: `root` page (`{ id, ...props }`), the default slot is told the `page`, `push` and `back` (null on the root), so a page opens another with `push({ id: 'add' })` and leaves with `back()`. Stacked views moved with `translateX`, the one below fades; the motion is `pageSlide.ts` (tested). Exports `back()` (true when it went back a page) and `canGoBack()`. A swipe from the left edge of the sheet goes back, the pages following the finger (the plugin pan handler: `startEdges`). Android: `SettingsSheet`'s `onBack` is called on the system back first. `PageHeader`: `title`, `subtitle`, `icon` (a filled Phosphor glyph in a 40 tinted tile before the title: the stop and station pages), `onBack` (none on the root page), the actions in the slot at the right (`col={2}`). The transit sheet (`features/trains/TransitPagesSheet.svelte`, opened by `showTransitSheet`) is a second `PageStack` host |
| `Chip` | a filter or a small action (Download, Rescan): glyph and word, 32 high | `label`, `icon`, `selected` (a fill, bold, a check on Android), `disabled`, `compact` (24 high, flat on iOS 26 too: a link or a fact inside a card, as in the info page of a place), `onTap`, `onLongPress`. Plain, not glass |
| `SearchField` | the search field of a sheet or page: a filled bar, magnifier, clear | `hint`, `onChange(text)` |
| `QuickToggles` | the switches under the tabs | `toggles` (`id`, `icon`, `title`, `on`, `onToggle`): up to 4 in a row (3 with `compact`, the small tile with the title beside the icon), more wrap into balanced rows (`toggleLayout`). iOS 26: a glass `mdbutton` per tile, tinted when on (the title size is the css `font-size` of `.ui-qtile`) |
| `StoreToggles` | the tiles of a group of boolean options, each with its own store | `options` (`key`, `icon`, `title`, `store`, `onLongPress`): `QuickToggles` that follow their stores |
| `ChoiceBar` | a few modes picked by an icon (travel mode) | `options` (`value`, `icon`, `title`), `value`, `onChange`. iOS 26: the system tab bar (`ui-bottomnavigationbar`: glass capsule, sliding lens, drag), needs a native `image` (`res://ph_…`) per option. Elsewhere (Android): connected button group, the chosen one opens to show its name. `card={false}`: no card, for the top of a panel. `onSettings`: the chosen mode carries the tune glyph and a hold opens its settings; `modified`: a dot after its name (iOS, e-ink) |
| `TabStrip` | the icon tabs of a sheet | `tabs` (`id`, `title`, `icon`), `selected`, `onSelect`. Icon over label, the selected one filled (Android: a pill behind the icon). The caller swaps the content |
| `Section` + `Row` | a page: label over a group of rows | `Row`: icon, title, subtitle, value chip (`menu` for a caret), slot = a control, `chevron` = opens a page (never both). Pass `position={rowPosition(index, count)}` |
| `MenuHeader` | the header of a popover menu: tile, title, one line; a back arrow in a sub menu | `title`, `subtitle`, `icon`, `iconFontFamily`, `back`, `onBack` |
| `SwitchMenu` | a popover menu of switches (a `MenuHeader`, then a compact `SettingRow` each), it stays open while they are turned | `title`, `icon`, `switches` (`id`, `title`, `subtitle`, `icon`, `value`), `onToggle(id, value)` |
| `SliderMenu` | a popover with one slider (`showSliderPopover` in `utils/ui`): a compact `SettingRow` | `min`, `max`, `step`, `value`, `defaultValue`, `formatter` (the ends), `valueFormatter` (the chip), `onChange` |
| `SettingRow` | the one setting row, of a sheet or a popover (`compact`): icon, title + info glyph, description, value chip, settings button, slider (with a tick at the start value and a word under each end) or switch (`rowTap`); a changed row has a reset arrow, and a dot when compact. `StoreSlider` / `StoreSwitch` bind it to a store | `title`, `description`, `caption`, `icon`, `onInfo`, `changed`, `onReset`, `valueText`, `onValueTap`, `slider` (`min`, `max`, `step`, `value`, in the unit of the setting: `sliderScale` makes the native whole steps), `defaultPosition` (0 to 1), `captionLeft/Right`, `onSlide`, `checked`, `onSwitch`. `directions/profileSettings.ts` maps a Valhalla setting to it |
| `OptionChip` | a setting of a route in the directions panel | `label`, `icon`, `level` (0 to 1: the meter under the name, none = a plain on/off chip), `on` (the option is on: container fill, bold label, a check on Android; `valhallaSettingIsOn` says it, a tap sets `valhallaSettingToggled`), `onTap`, `onLongPress`: the meter is the permanent cue of the hold |
| `TextButton` | a word or a glyph that is tapped and drawn by its own class (a value chip, a reset glyph, the words of a status pill) | `text`, `fontFamily`, `filled` (Android: the css background is the fill), `disabled`, `accessibilityLabel`, `onTap`, `onLongPress`. iOS 26: the system's `plain` button; Android: the Material one (`.ui-textbtn` undoes its minimums); before 26 a label |
| `ActionMenu` | the popover menu of an item, its sub menu, a choice menu (COMPONENTS.md, "Popover menus") | open it with `showActionMenu(page, { anchor })` (`utils/ui`), which resolves with the action picked once the popover is gone. A `MenuPage` (`menuLayout.ts`) is a header (`title`, `subtitle`, `icon`; no `title` = no header, for the actions of a control such as the navigation rail's `⋮`) and `actions` (`id`, `name`, `icon`, `group`, `danger`, `checked`, `page`). `bigActions: 3` makes the first three actions that can be (not `danger`, not a sub menu) tiles, 316 wide; none, 268 wide, is a choice menu (`checked` = the tick). Rows of one `group` stay together, a hairline between groups, `danger` alone at the end. An action with a `page` is a sub menu: `showActionMenu` replaces the popover by the page, at the same anchor, with a back arrow (`back`, reports `MENU_BACK`). Heights are fixed (`menuMetrics`): the list is the only part that scrolls. An item's actions are grouped by `itemActionGroup` (`itemActionOrder.ts`) and promoted with `leadingActions`/`order`. iOS: the system popover draws the glass and the arrow, Android the tonal panel, e-ink the outline (`_action-menu.scss`). `onShown` gives `update` to change the page after it is open (the subtitle of the long press menu) |
| `Progress` | linear progress | wavy on Android, a 4 bar on iOS |

iOS `switch` and `slider` stay the native elements: only their colours come from the css. The Android slider is the
extra small expressive one (theme `sliderStyle`).

## Icons

The icon set of the design is Phosphor: `ph-name` (regular) and `phf-name` (fill) in a string, replaced by the glyph at build
time like `mdi-name`. The components here draw them with the `ph` font by default (`iconFontFamily` for another one; fill is
`$fonts.phf`). The legacy wrappers (`Pill`, `SegmentBar`) keep Material icons until their callers move. Names are those of
phosphoricons.com. Do not mix the two weights of one icon in a row of states: the state is the fill.

The legacy `mdi-name` (and `$fonts.mdi`) of the rest of the app is drawn with Phosphor too: the build maps each name through
`scripts/icons/mdi-to-ph.json` (a name Phosphor has under the same name needs no entry; a new unmapped name warns in the build), so a
screen moves to `ph-name` when it is touched, with no big bang. `mdid-name` and `$fonts.mdiData` stay the real Material Design Icons,
for the icons users pick for their items (stored as MDI glyphs). Do not use them for anything else.

What the system draws itself (an `appBarItem`, a menu, a bottom bar item) takes a native image, not a glyph: write
`res://ph_share_network` (`phf_` fill, `phx_` extra; underscores, so the build's `ph-` replacement leaves it alone), then run
`python3 scripts/native-icons/build.py`. It scans the code for those names and writes an Android vector drawable (tinted by the theme)
and an iOS template image set (asset catalog). The generated files are committed.

## Adding a control

1. Spec it in `COMPONENTS.md` first. 2. Its looks go in `_controls.scss` under a `.ui-` class, with the three platform
blocks. 3. The component only maps props to classes. 4. A new colour is a palette entry in both platform files, never a hex in a component.

## Written for Svelte 5

These components are still Svelte 4 (svelte-native pins it) but use only what ports without a rewrite:

| Do | Becomes in Svelte 5 |
| --- | --- |
| `export let` props, typed, one block at the top | `let { ... } = $props()` |
| callback props `onTap`, `onChange` | the same; `on:` is gone |
| `export { className as class }` | `let { class: className } = $props()` |
| `$: x = f(a, b)` for derived values only, one expression each | `$derived` |
| local `let` for state | `$state` |
| the default slot for content, props for everything else (`icon`, `title`) | `{@render children?.()}` |
| `$$restProps` on the root only | `...rest` |
| logic that is more than a line in a `.ts` next to the component, with a test | unchanged |

`Row` forwards `on:tap` and `on:longPress` with `forwardEvents` (an action over the parent's `on:` listeners): the native listener exists only
when the parent uses the event. A bare `on:tap` would always add one, and it must be the only listener of its event on the element
(with a handler beside it the forward is lost). A component that wraps `Row` forwards with a bare `on:tap` as before.

Do not: put side effects in `$:`, use `createEventDispatcher`, `$$props`, `$$slots`, named slots, or two-way `bind:` between
components. `on:tap` / `on:longPress` on a native element stay at the leaf: that is svelte-native's own event syntax.
