# Components — v8 specs

Sizes are px/dp as drawn at 390 wide. "System" means: use the platform control, do not restyle it.
Colour names refer to [`tokens.json`](tokens.json).

## iOS (Liquid Glass; native controls)

**Glass is for floating surfaces only**: map buttons, search bar, vertical button bar, bottom sheet,
menus/popovers, tab bar. Content inside a sheet or page is plain.

| Component | Spec |
| --- | --- |
| Floating glass surface | Use the system glass. Neutral (no blue tint or coloured glow); only the prominent action is tinted. Mockup intent: radius per component, thin lit rim, soft shadow (light: `0 6px 20px rgba(24,40,96,.12)`; dark deeper), blur 22 + saturate. Levels thin / regular / thick = more opaque as they carry more content |
| Primary button | Tinted glass (`tint` `#2457F5`, dark `#86A9FF`), pill, 40 high, label 16/600, white (dark: `ontint`) |
| Tonal / outline / text button | Tonal = soft tint fill, outline = thin glass, text = tint label |
| Icon button on map | 44, round, thin glass; active = tinted |
| Floating vertical bar | 48 wide, radius 24, buttons 44 high, icons 22 |
| Segmented control | System: track `fill`, selected = white pill (dark: translucent white), 36 high |
| Switch | System `UISwitch` 51×31, on = green `#34C759` |
| Slider | System `UISlider`: 4 px track, `tint` min side, 28 round white thumb |
| Progress | 4 px bar, `tint` on `fill2` |
| Grouped list | Plain card: white (dark `#1C1C1E`), radius 24, rows ≥44, separators inset 16; row icon = 32 flat tint square (radius 9) with a white glyph |
| Chip | `fill` background; selected = `tintbg` + tint label. Plain, not glass |
| Bottom sheet | Top radius 38, docked to the edge (no bottom rounding), glass `thick`, grabber 40×4 |
| Page header | 56 high: glass round back button left, title centred |
| Page / surface colour | `#F2F2F7` light, `#08090D` dark. Flat. No gradients |

## Android (Material 3 Expressive)

| Component | Spec |
| --- | --- |
| Palette | Primary `#2145F0` (dark `#9DB6FF`), primary container `#D5DDFF`, tertiary `#FFD6B0`, secondary `#B9F0DC`, cool-tinted surfaces `#F7F8FF` / dark `#0C1020`, container steps `c_low` → `c_hh` |
| Font | Roboto Flex (Roboto if unavailable), bold headings; page title 26 bold left-aligned |
| Button | 40+ high, pill; selected/pressed morphs to radius 16. Kinds: filled, tonal, outline (2 px), text, danger |
| Connected button group | Segmented replacement: selected pill is filled `tint`, others `tintbg`, small gaps |
| Slider (XS expressive) | 16 high track in two parts with a 6 px gap each side of the handle, 4×44 handle bar, 4 px end stop dot. Active `tint`, inactive `tintbg`. Track outer radius 8, inner 2 |
| Progress | Wavy line, amplitude 4, period 22, stroke 4, round caps, `tintbg` remainder |
| Switch | 56×36; on = `tint` track, 28 thumb with a check; off = 16 thumb, 2 px outline |
| Grouped list | Segments with 2 px gaps on `c_low`; first/last radius 28, middle 6; row icon in a tonal rounded tile |
| Floating map buttons | 56-wide bar (radius 28) or 44 buttons with radius ≈ 0.36×size, `c_high`, small shadow |
| Bottom sheet | Top radius 36, docked, `c_low`, grabber 32 |
| FAB | Radius ≈ 0.34×size (rounded square), primary = filled `tint`, else `tintbg` |
| Toast | Inverse colours, radius 18 |
| Chips | Radius 12 |

## E-ink

Unchanged from the current app and v7: black on white, 1.5 px outlines, selected = black fill with a
bold label, no alpha, no motion, slopes as hatching (`#h1`–`#h3` patterns).

## Tabbed settings sheet (all platforms) — `screens/settings-sheet.jpg`

The docked sheet for settings that belong to a view: peak finder settings today, meant for **map options** and **3D terrain** too (same structure, different tabs). Code to build: one shared component, not a copy per screen.

Top to bottom, 16 side padding, 8 between parts:

| Part | Optional | Spec |
| --- | --- | --- |
| Handle | no | 4 high, 32 wide (40 on iOS), `ink3` at 60 % |
| Header | **yes** | icon (26, tint), title 18/600 (Android 500), subtitle 13 `ink2`, close button 44 at the right. 52 high. **Drop it when the screen under the sheet already says what it is**: the sections get 52 more. Without a header the sheet is dismissed by dragging it down and a 6 spacer sits under the handle. |
| Icon tabs | no | icon over label, 5 at most, the selected one filled (iOS/Android `tintbg`, E-ink black). Pinned: only the sections scroll. |
| Quick switches | **yes** | Under the icon tabs (under the header when the sheet has no tabs). Tiles **56 high, icon above one word**, radius 16 (Android 22, 16 when on), 8 gap. **Up to 4 share the row width** (3 and 4 fill it). **More wrap into balanced rows**: 5 = 3+2, 6 = 3+3, 7 = 4+3, 8 = 4+4; every tile keeps one width and the last row is left aligned. Rule: `rows = ceil(n/4)`, `columns = ceil(n/rows)`. On = filled and bold (iOS `tintbg` + `tint`, Android `tint` + `ontint`, E-ink black), never colour alone. They act on every tab and apply at once. Same tile as the main menu popover (60 high there). Reference: `quick_toggles` in `reference-source/screens14.py`. |
| Section title | yes | 13/600 `ink2` above its container (E-ink uppercase) |
| Section container | no | **iOS**: plain grouped card (white / `#1C1C1E`), radius 24, hairline dividers. **Android**: one tone *above* the sheet: the sheet is surface container low, the sections are surface container (`c`), radius 24 outside and 6 between rows, 2 apart, **no shadow** (M3 expressive raises by tone, not by shadow). Value chips inside use `c_high`. **E-ink**: 1.5 outline, radius 10. |

Why the Android tone: the sheet and a `c_low` section are the same colour, so the sections vanished. Elevation in this design is tone for content and shadow only for things that float (menus, the sheet itself).

Today's code: `map/MapOptions.svelte`, `map/Terrain3DSettings.svelte` and the peak finder settings each build their own. The next step is one component with `header` (optional icon, title, subtitle), `toggles` (optional), `tabs` and a section slot.

### Tab bar that hides on scroll

The icon tabs may slide away on scroll down and come back on the first scroll up (board `C_settingssheet`, last section;
animated: `screens/tabbar-autohide-ios.gif`, `screens/tabbar-autohide-android.gif`, left = wrong, right = right).
**The returning bar must have its own background.** On iOS glass and on an Android tonal sheet a transparent bar lets the
sections show through the tabs.

- The bar is an overlay: it slides in over the content (translate / alpha). **Nothing else moves or resizes**, the scroll offset is untouched.
- Background, full sheet width (it bleeds over the 16 side padding), under the bar's 64 pt (6 top padding + tabs):
  iOS = the sheet tone at 92 % (light `#F6F7FA`, dark `#1E1E21`) with a 24 pt blur (a plain blur view is enough); Android = the sheet tone (`c_low`) solid; E-ink = white with a 1.5 pt black line under it.
- Under the bar a **14 pt gradient** of the same tone to transparent softens the cut (not on E-ink).
- No fill is added to the tabs themselves, only the strip behind them. E-ink: no slide, the bar appears at once.
- Hidden state: content runs up to just under the handle, no strip.
- Rejected alternative: shrinking the scroll area under the bar (clip + fade). It looks the same but needs the scroll view's frame to animate with the bar, which was judged too hard to build.
- Reference: `tabbar_backing` in `reference-source/screens14.py`.

## Slider row (settings) — `C_sliders` board, `srow` in `reference-source/ds.py`

Title line, then the slider. **Nothing gets a column of its own**, so the slider always spans the full card width
(a trailing info button in its own column squeezed the title, the chip and the slider; do not do that).

| Part | Optional | Spec |
| --- | --- | --- |
| Leading icon | yes | same tile as a list row (iOS 32 `tint` tile, Android 40 `tintbg` tile, E-ink outline). On the title line only, the slider still starts under it at the card padding |
| Title (+ description) | no | 17 iOS / 16 Android. Wraps freely |
| Info | yes | a 17 `info` glyph in `ink3`, **right after the last word of the title** (never wraps alone). About the title, so it sits on the title. Hit area 44, taps open the explanation |
| Value chip | no | `vchip`: radius 8, 30 high (Android 32), `fill2` / `c_hh`, E-ink outline. Never a full pill. No caret (a slider value is not a menu) |
| Settings button | yes | a bare 21 icon (`gearsix`, `slidershorizontal`) **after the chip**, no background so it cannot read as a second chip. It acts on the value (opens its detail sheet). Hit area 44 |
| Slider | no | full card width, 12 under the title line, 14 side inset |

With both info and settings the title may wrap to two lines; that is fine, the chip and the button keep their place.

## Slope colours (all platforms, from the existing legend)

Light stroke `#2A9788 #B87E00 #D4511E #9E1B3A #6B7C8C`, dark stroke `#59C7B8 #F2C14E #F2763A #F0506E #8D9CAA`.
Fills are in `reference-source/tok.py` (`SLOPE_L`, `SLOPE_D`).

## Popover menus (`screens/menus.jpg`, board `Screen_menus`)

Code today: `showPopoverMenu` and `showActionsGrid` in `utils/ui/index.common.ts` (the grid is used by `search/Search.svelte` and `bottomsheet/BottomSheetInner.svelte`), `components/common/OptionSelect.svelte`, order of the item actions in `mapModules/itemActionOrder.ts`.

The grid of equal tiles (3 by 3, 92 high rows, 100 wide) is right for the main menu, whose tiles are tools of the same weight. It is wrong for the actions of an item: nine actions look the same, Share weighs as much as Information, labels of one or two lines (French: "Visualiseur de sommets en 3D") make the rows ragged, and the popover covers the very row it acts on.

One grammar for the menu of an item, its sub menu and a choice menu:
- **Header** (52 high): small tile with the glyph of the item, its title, one line of context. It says what the actions are for. The row it comes from stays visible and tinted; the popover sits under it (iOS and E-ink: arrow to the `⋮`; Android: a drop down).
- **Up to three big actions** (68 high tiles, icon over one word): the **first three of the sorted actions** (Information, Save, Directions for a place; Edit, Navigate, Profile for a saved route). A feature can **promote** an action: put it first for an item with `leadingActions` (what `sortItemActions` already takes), or give it a low `order`. No other flag is needed. Example: while a route is edited, Add to route is promoted on the map point menu.
- **One list** under a hairline: rows 44 high, glyph 22, label on one line (never wrapped; shorten the string, keep the long one as the accessibility label). Groups separated by a hairline, not by headings: route, learn and see, more. Share last, with an arrow because it goes deeper. A destructive action (Delete) is alone in the last group, danger colour.
- **Sub menu in place**: the content is replaced and the header gets a back arrow; no second popover on top of the first.
- **Choice menu**: same panel, header and rows, no big actions; the current choice has a tick. Use for search sources, map style, sort, share formats.
- 316 wide for an item menu, 268 for a choice menu. Surfaces: glass on iOS (radius 28), tonal plus shadow on Android (radius 24), white with a 1.5 pt outline on E-ink (radius 16).
- The row height of a menu with 9 actions is 3 big + 6 rows: about 400 pt, no scrolling; more than that scrolls the list part only.
- **Long press on the map** is new: the app has none (a long press only adds a waypoint while a route is edited; `Map.svelte` line 2167 is the `⋮` main menu, which keeps its own layout). Proposal on the same menu: a pin where you pressed, a header with the coordinates, elevation and nearest name, Directions (filled, with the glyph of the map's directions button), Save and What is here on top, then Weather here, Astronomy, 3D peaks viewer, Copy coordinates, Share position. Board state 5.
- Others to move to this: the menu of `ItemsList` (⋮ on a saved item), `StylePicker`, `LayersMenu` options, `RouteLensCard`, the share menu of `itemActions.ts`. The main menu and the transit lines popover keep their own layout (tools and switches).

## Route planning panel — `screens/plan.jpg`

`directions/DirectionsPanel.svelte`, styles in `styles/_directions.scss`. A docked panel (UX rule 1): glass on iOS 26, container fill on Android, white with a 1.5 outline on e-ink, radius 38 / 36 / 16 at the bottom only, the status bar belongs to it. Top to bottom, 8 at the sides:

| Part | Spec |
| --- | --- |
| Header (56) | plain back arrow (outlined on e-ink) and the travel mode bar (`ChoiceBar`): car, motorbike, walk, bike, plus the modes a feature adds (transit). The chosen one shows its name, the tune glyph (hold = its settings, UX rule 2) and a dot when its settings are not the defaults |
| Points | one pill per point (44 high, 8 of air): grip, name, eye (on = fill), bin. Left: the route line, target ring (start), dot (stop over), pin (end). Tap a pill searches that point, a hold on it drags it. Swap sits to the right of the second row, dimmed with fewer than two points |
| Options | one row of `OptionChip` that scrolls: glyph, name and a meter under it. Tonal = the option is on (turned up at all within its own range); the meter is where it stands in that range. Tap turns the setting, a hold sets its exact value. Shortest and Alternatives follow, without a meter |
| Actions | Get route (the one filled button, dimmed under two points) then undo, redo, more (a menu of switches, `SwitchMenu`: the header and hairlines of the other menus, anchored to the button) and a caret that makes the list of points taller (2 rows compact, up to 6 expanded, then it scrolls; dimmed when there are no more than 2 points), 40 round tonal buttons |
| Grabber | 40 x 4 at the bottom edge. Swipe it up or tap it and the panel folds to a strip under the status bar (summary: mode glyph, start → end); swipe the strip down or tap it to unfold |
| Tip | the first time a route is computed offline, a snack says a hold on Get route computes online |

### Settings popovers (switches and sliders)

Code today: `components/directions/DirectionsSettingsPopover.svelte` (title, type pills, sliders or switches, reset) inside `common/PanelPopover.svelte`, opened by `DirectionsPanel.svelte` (`showMoreOptions` and the profile settings). They were designed on the route planner boards (`tune`, `option`, `more`); the app shows them differently, see below. Board `Screen_menus`, state 6.

- **Fixed width**, 320 (268 to 320 by content), not a share of the screen times the font scale: at 70 % of 390 and a large font the titles ran on 3 lines at about 20 pt.
- **Title 15 (600), note 13, switch at the right**, vertically centred. A title is at most two lines (shorten the string; the long one stays the accessibility label), the note one or two.
- **Rows as tall as their text**, a hairline between rows, 12 pt padding above and below. A row is never cut: the third switch of the screenshot ("steps") was out of view because the list had a fixed height of 80 per row. When the list is taller than the room, it scrolls and a fade shows there is more.
- **Surface**: the panel look on iOS too (glass with a solid enough tint), not the native popover background: that one lets the map and its markers show through as a blur (a blue blob in the screenshot).
- Same rows as the settings sheet rows (`srow` for sliders, the switch row of the tabbed sheet): one grammar from popover to sheet.
- They stay a popover on the `⋮` of the directions panel: the panel has no room for them, so they do not move to the route options sheet (decided).

### Profile settings popover (sections) — `screens/profile-settings.jpg`, board `Screen_plan_profile`

Built: `directions/DirectionsSettingsPopover.svelte` (sections in `directions/profileSettings.ts`, row `ui/SliderRow`, activity row `ui/ChoiceBar`). Decided while building: Car and Motorcycle have 8 to 9 settings, not fewer than 6, so they get two sections too (Main roads, Small roads and ferries). The popover keeps the height it opened with (the tallest section, up to 70 % of the screen), the other sections leave air under them. The slider popover of the option chips (`ui/SliderMenu`) uses the same grammar: right = more wanted, a word under each end, a chip as wide as its text.

Code today: `DirectionsPanel.svelte` `showProfileSettings` builds one flat list from `used_settings[profile] + used_settings.common` (15 sliders for Walk) and hands it to `DirectionsSettingsPopover.svelte`. Every row repeats a reset icon, the min and max numbers sit on the track, the value is a bare number and the title is the long sentence.

- **Header** (fixed): profile tile, name, "n changed" (or "default settings"), and Reset (all) on the right, only when something changed. No bottom button.
- **Activity row** (fixed): icons only, the selected one names itself (Walk: Normal, Mountain, Running; Bike: Enduro, Road, Normal, Gravel, Mountain).
- **Sections**, one open at a time (opening one folds the other), the body scrolls under the fixed header with a fade at the bottom (hard cut on e-ink). Header row 48: icon, name, "n changed" in the tint or "n settings", caret. A profile with fewer than 6 settings (Car, Motorcycle) has no sections.
- **Row** (96, Android 110): short title + info glyph (the long sentence of today moves behind it), value chip with its unit (`4.5 km/h`, `T6`, `×10`), slider, a word under each end, a tick at the default. A changed row has a dot and its own reset arrow; the others have none.
- **Direction**: the right end always means more wanted. Factors and penalties (`*_factor`, `*_penalty`) are drawn reversed, Avoid on the left; the stored value does not change (the chip shows the multiplier). `valhallaSettingLevel` already reverses them for the chip meter.
- A switch setting (`exclude_unpaved`) is the same row without the slider.
- Walk sections (proposal): Pace (walking_speed, weight), Terrain (use_hills, max_hiking_difficulty, step_penalty), Paths (use_tracks, walkway_factor, sidewalk_factor, use_living_streets), Roads and ferries (use_roads, driveway_factor, alley_factor, service_factor, service_penalty, use_ferry). Bike: Pace and load, Terrain and surfaces, Roads, Paths.
- Short titles are mine (French too: Accès privés, Ruelles, Voies de service, Rues résidentielles, Escaliers). Two of the French strings are wrong today: "pénalité de pas" is the steps penalty (escaliers), "voies de navigation" is the driveway (accès privé).
- Open: `use_hills` and `use_tracks` run from −20 to 1, so 0 to 1 is the last 5 % of the track; `service_factor` and `service_penalty` both exist for the same roads.

## Sheet with pages (in-sheet navigation) — `screens/layers.jpg`, board `Screen_layers`

Code today (`layers/LayersMenu.svelte`): opening the settings of a layer, Offline data or Add does `closeBottomSheet()` then `showBottomSheet(...)` again (after 500 ms on iOS), and `CustomLayersModule.addSource` opens a picker sheet with no parent. Four sheets, each closing the one below. `PeakFinderSource.svelte` opens `LayerOptionsBottomSheet` on its own.

- **One sheet, pages inside it.** Opening a page pushes it: it slides in from the right, the page below slides out to the left and fades. Closing slides it back. No second sheet, no wait.
- **Back**: a 40 round arrow at the left of the page header (same as the route planner header). Android system back and the iOS edge swipe do the same. A swipe down closes the whole sheet from any page. The root page has no arrow.
- **Same height on every page** (576 on the board, 40 % of the screen left to the map). The map above stays live and undimmed, so a slider shows its effect while moved.
- **Page header** (52): back arrow, title 20, one grey line under it (cache size, folder), actions on the right only where the page has one (Add on the root page).
- **Pages**: Layers (toggles, Offline data row, layer stack); Add a layer (search, thumbnails, added ones dimmed and marked, picking one adds it and slides back); Layer settings (Download, Cache only, Tile filter on top, rows like the profile popover, Clear cache and Remove layer in a footer); Offline data (Rescan, Change folder, archives with a switch each). Change source of an imagery layer pushes the Add page. The Hybrid imagery row opens the settings page like a layer row.
- A row of the stack opens its settings on tap; its long press keeps the action menu (to be drawn with the popover menu of `Popover menus`).
- Built: one `showSettingsSheet` whose view (`layers/LayersSheet.svelte`) is a `ui/PageStack`: stacked views moved with `translateX` (a `frame` would need a native navigation controller inside the sheet), no waiting between pages. A swipe back (iOS) starts in the first 44 pt of the sheet, which floats a few points off the screen edge, so the screen edge itself never reaches it.
- Other sheets with the same problem to check: item info to edit item, route options.

