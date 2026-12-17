# Map controls and navigation

Images: `screens/map.jpg` (rest), `screens/map-states.jpg` (5 states), `screens/nav.jpg`, `screens/nav-states.jpg`,
`screens/route.jpg`, `screens/prof.jpg`, `screens/symbol.jpg`, `screens/place.jpg`. Exact geometry: `reference-source/screens12.py`.
Sizes below are for a 390 pt wide screen. Sample text and numbers in the images are made up.

## The map at rest

| Where | What | Notes |
| --- | --- | --- |
| Top left | **Search button**, round (44 iOS, 48 Android/E-ink) | A button only, no field: search opens full screen anyway. Glass on iOS, tonal on Android. |
| Top right | **Main menu** `⋮` (three vertical dots, `mdi-dots-vertical`; round on **every** platform, like the search button; the glyph stays the same while it is lit, only the fill changes) | Tap = main menu. Long-press = map options (was the search bar's menu button). |
| Left, under the top bar | **Tools bar**, 48 wide, 40 high buttons (4 tools = 168) | Same `ButtonBar` `buttonSize` 40 as today: full screen, 3D, profile, routes. Compact on purpose. |
| Bottom left | List and layers, two small round buttons | Unchanged from today. |
| Bottom right | **Locate capsule**: travel mode half (bike) over the locate half | 48 wide (52 on Android). Tap = find me, long-press = watch. Travel mode half picks walk/bike/car/auto and is the profile used for directions. |
| Bottom right, left of the capsule | Scale bar | Back where it was. Not covered by anything. |

## Buttons that come and go

- **Bearing button** (top right, under `⋮`): only when the map is rotated (`currentMapRotation !== 0`). A compass needle turned by the map's bearing, so it cannot be mistaken for heading-up. Tap = back to north.
- **Directions button** (above the capsule): only when a place with a position is selected and not navigating. A turn arrow in a tinted diamond, the usual directions symbol. Not shown on a route sheet: its action row already has directions.
- **Heading-up** (upright arrow, above the capsule): only while *watching* location (not while querying, not while navigating). Tap = the map turns the way you face and the position dot becomes an arrow (`navigationModeStore`; the map also tilts when navigation mode is on, like car navigation). Outline = off, filled = on. The icon is the shape the dot takes (today `mdi-navigation` / `mdi-navigation-outline`).
- **Record** (red dot, above heading-up): same visibility. Tap = start recording a track (`RecordButtons`, `start_recording`).
- **Speed and altitude panel** (top row, centred between the search button and `⋮`, 44 high): only while watching location (the Speed quick switch of the main menu). A widget, not a bottom bar: the scale bar keeps its place. The row is free because search is only a round button; the panel never reaches the two buttons, so the bearing button under `⋮` and the tools bar stay clear. Hidden while navigating (the banner takes the top), while the directions panel is open and in the peak finder.

Today's code for all of these is in `map/MapScrollingWidgets.svelte` and `map/LocationInfoPanel.svelte`; the design changes their look and position, not what they do.

## Locate states (`map-states.jpg`)

1. **At rest**: compact capsule. Locate glyph `crosshairsimple`. Nothing else.
2. **Locating once** (tap): a ring spins around the locate button only until the fix arrives. A pill to its left says "Locating… ±35 m". Nothing grows, nothing moves.
3. **Watching, just started** (long-press): the button fills with the accent colour and its glyph changes (`gpsfix`), the pill says "Following ±5 m", the speed panel opens at the top, heading-up and record appear.
4. **Watching, settled**: the pill folds away after a few seconds. Fill and glyph stay, so colour is never the only signal.
5. **A place selected**: the capsule rides above the peek sheet, the directions button appears.

**No looping animation, for battery.** At the start of watching, two rings pulse out around the button three times
(about 3 seconds) and stop. After that nothing animates while watching. The locating spinner runs only until the fix.
Respect the system's reduce-motion setting (no pulse at all).

The pill grows to the **left** of the capsule, never below it: the bottom edge is the home bar and the button the thumb is on must not move.

## Main menu (`screens/main-menu.jpg`)

Opened by the `⋮` button (top right), which stays lit while the menu is open. Anchored under it, 292 wide, glass on iOS, tonal surface on Android, outlined on E-ink. Top to bottom, matching what `showMapMenu` in `Map.svelte` offers today:

1. **Quick switches**, four tiles in a row (icon over a one-word label; filled and bold when on): Dark, Offline, Legend, Speed (speed and altitude panel). A tap applies it and closes the menu (the `toggles` prop today).
2. **Tools**, tiles four across: Compass, Altimeter (only if a barometer exists), Astronomy, Screenshot, and Satellites on Android only (it wraps to a second row there).
3. **One short list** in a grouped card: Map options (the sheet the long press on `⋮` opens, so it can be found without knowing the gesture), Map style (only with local data), Administrative regions (a switch), Import data, Start/Stop tile server. Anything a feature registers with `menuItems` and `section` lands here: `map`, `data` and `app` items in that order.
4. **Footer**, two buttons: Settings and Gestures (opens the gestures overlay of the current screen).

The long press on `⋮` stays as the shortcut to the map options, which are also the first row of the list. Keep `notRows` (`legend`, `web_server`, `gestures`): they are shown as a pill or the footer, not as rows.

## Transit lines popover (`screens/transit-lines.jpg`, board `Screen_transit`)

Opened by the train button of the tools bar (it stays lit while open). Code: `features/trains/TransitLinesPopover.svelte`. Replaces a list whose
first rows were actions and whose other rows were check boxes.

- **Lines here** is the action, so it is a **button**: full width, 44 high, primary (it loads the public transport lines around the spot on the map), magnifier glyph.
- When lines are on the map the button keeps its place (searches again here) and a tonal **Hide** button (eye-off glyph) sits beside it. Hide replaces the old "hide transit lines" row.
- Under it, a small label "Show on the map" and **four toggle tiles** in one row: Tram, Bus, Metro, RER. Icon over one word, 60 high, on = filled and bold, off = quiet fill. Same tile as the quick switches (`toggle_tile` in `reference-source/screens13.py`). They apply at once and keep the popover open. No check boxes.
- Width 292, glass on iOS, tonal surface on Android, outlined on E-ink. Anchored beside the button, arrow on iOS and E-ink.
- Strings: the tile labels need one-word versions (the current `tram`, `bus`, `underground`, `regional_trains` strings are too long for four tiles); keep the full strings as the accessibility labels.

## Legend widget (`screens/legend.jpg`, board `Screen_legend`)

Opened by the **Legend** quick switch of the main menu. Code: `map/MapLegend.svelte`, store `stores/legendStore.ts`, placed in `map/Map.svelte`. It is a reference you read
while looking at the map, so it stays a **docked panel**, not a sheet: the map stays visible and tappable beside it.

- **Place**: top right, 12 under the `⋮` button, 8 from the edge (the old one sat under the compass). Width 232 (was 220). Hidden while navigating or when the peak finder is on, as before.
- **Height** follows the content, up to 45 % of the screen; past that the list scrolls, with a 14 pt fade on the edges where more is hidden (none at a scroll end).
- **Header** 48 high: list glyph, "Legend" 16, close button. The close button is 32 visible with a **44 target** (it was 28).
- **Sections**: a quiet title (13 semibold, secondary ink; E-ink: 12 bold capitals). The route lens section (the colours of the selected route, e.g. slope) comes first and its title is in the accent colour. Then the map style sections as `getLegend` returns them.
- **Rows** 30 high, label 13 (was 12), one line. The swatch sits in a **well** 44 by 20, radius 6, on a faint neutral plate with a hairline, so pale colours (snow, lake, built-up) stay visible on glass. Swatch kinds as now: line (solid, dashed, double), fill (colour, hatch pattern), point (disc plus glyph), shield (plate plus text), label.
- **Empty**: the header stays; one glyph, a title and one line say there is nothing to explain at this zoom (string `no_legend`, longer wording needed). The switch never looks broken.
- **Surfaces**: glass on iOS (radius 26), tonal surface plus shadow on Android (radius 24), white with a 1.5 pt outline on E-ink (radius 14). On E-ink the slope colours become line weights and dashes, since colour is not available.
- The labels, section names and swatches drawn in the board are samples; the real content comes from the map style.

## Routes on the map (`screens/routes.jpg`, board `Screen_routes`)

Saved routes and tracks, drawn by the inner style (`items` and `items::selected` in `app/assets/styles/inner.zip`, `voyager.xml` and `eink.xml`). Proposal, to tune on device.

Today: unselected is a 2 pt line (4 at zoom 18) on a 4 pt white casing (8 at zoom 18), so it is thin on a busy map. Selected is an opaque 4 pt line (6 at zoom 18), white edge, opacity 0.9 at zoom 18, so it hides the road or track under it. Planned directions already fade to 0.55 when zoomed in; selected saved routes do not.

- **Idea (replaces the first "thin core in a band" try, which put the see-through part around the route and kept the centre opaque)**: an **outline with a see-through inside**. The centre is where the road is, so the centre is what must show.
- **Selected A**: white outline 1.5 pt, always opaque (the route is always found). Inside = route colour, width 4 at zoom 8, 7 at 16, 10 at 18; opacity 1 up to zoom 13, 0.5 at 16, 0.35 at 18. Zoomed out it is a solid line (nothing useful is under it); zoomed in the road, track or path shows through. Arrows kept.
- **Selected B**: as A with a thin route-colour line (1.2 pt) just inside the white outline, so the route still reads on a white road or a snowfield. Shown for comparison; pick A or B.
- **Unselected**: bolder (core 3 to 5 pt, white casing +3), solid. Option: same see-through inside from zoom 14, down to 0.7 opacity at zoom 18.
- **E-ink** cannot do transparency: solid when zoomed out, an **open ribbon** (white then black outline, clear inside) from zoom 13.
- To check on device: the inside needs `stroke-opacity` while the outline is the symbolizer's `border` (outside the stroke). Planned directions already use a border with `stroke-opacity`, but whether the border keeps its own opacity needs a try. If not, the outline needs its own symbolizer.
- Open: the lens colouring (slope and the other lenses) is 9 to 12 pt opaque with a wide white case; it hides the road more than the plain selected route. Not redrawn yet.
- The base map in the board is a stand-in I drew; the widths are mine.

## Results pager and proposed routes (`screens/results.jpg`, board `Screen_results`)

One pager for every list of places shown on the map: the results of a search today, proposed hiking and cycling routes next (a Komoot-like "routes around me"). Code: `search/MapResultPager.svelte` (the pill with its close button, then a `pager` of `ui/FloatingCard` shells), `search/PlaceCard.svelte` (the place card; the route card is not built yet and would be another content in the same shell).

Shared shell:
- **Cards float**, 326 wide on a 390 screen (glass on iOS, tonal on Android, outlined on E-ink), radius 28, the neighbours showing **22 pt** on each side. Today `PAGER_PEAKING` is 60, which squeezes the card to about 252 and cuts titles and buttons.
- **A pill above the cards** says what was searched and the position ("Pizza · 2 of 12"), with a **close** button at its right: closing is visible, not only a swipe down. Clearing the results still clears the search. Tapping the pill frames every result again.
- The map buttons (tools bar, list and layers, locate capsule) ride **above the pager**, as for any sheet.
- On the map, **every result is a pin with the icon of its kind** (the board draws ring dots and one pin; the user chose pins so the place is clear at a glance). The places are white pins with an accent glyph and outline; the page shown is a bigger accent pin with a white ring (E-ink: black and white). Swiping selects the next page; tapping a pin goes to its page and closes any item sheet, a result is never opened as an item of its own from the map. The pins are drawn by `search/resultPins.ts` (a marker bitmap per icon, like the user location).

Place card (162 high): icon tile, title, address, distance; the open state chip with the details at its right (wheelchair, food…); then one row: **Save** primary, then up to three icon buttons (info, then website, phone…, the most useful first; the information page has the rest). It replaces the pills of today, which were a scrolling row.

Route card (206 high), same shell:
1. Activity tile, name, a line (kind and distance from you), bookmark button.
2. Four figures: distance, ascent, duration, difficulty chip (Easy green, Moderate amber, Hard red, plus a word: never colour alone).
3. **Profile coloured by slope** (the slope colours of `COMPONENTS.md`) and, right under it on the same distance scale, the **surface strip** (path, track, gravel, paved).
4. The three main surfaces in figures, and a quality score at the right.
- On the map, all proposals are drawn: the chosen one in the route colour (selected look, see the routes board), the others thin grey-blue, each with a label (letter and distance) that goes to its page when tapped. Start flag at the shared start.
- Tap on the card opens the full route page (the stats, surfaces and way types views already designed). The card never has more than this; "Start" lives on the page.
- E-ink: no slope colours (grey profile with a black line), surfaces in greys with separators, alternatives dotted.
- Sample content (names, figures, routes) is mine; the data (surface, difficulty, quality) comes from the routing and analysis of the route features.

## Map buttons under a bottom sheet (`route`, `prof`, `symbol`, `place`)

A selected place or route does **not** hide the map buttons. Top bar and tools bar stay where they are. List, layers
and the capsule ride **just above the sheet** (12 pt gap) and move with it. They fade out only when the sheet is dragged
high enough to cover them. The older design drew a different top tool strip on route sheets; it is gone.

## Navigation (`nav.jpg`, `nav-states.jpg`)

- **Maneuver banner** at the top (follows the theme), with speed and altitude: the separate speed panel and the search/menu buttons are not shown.
- **Tools bar stays on the left** under the banner (full screen, 3D, profile, routes). The real app already keeps it at `navigationRailTop`.
- **Navigation rail on the right**: compass/bearing (turns with the map), recenter (dimmed while the camera follows you, lit after you pan away, with a "Recenter" pill), more `⋮`.
- **More menu**: undo reroute, record track, navigation settings, settings, then *Stop navigation* apart in red (confirm in a dialog).
- **Panned away**: the locate capsule comes back above the dock so one tap re-engages the navigation camera (`askUserLocation` already does that while navigating).
- Bottom: the dock sheet with distance, ascent, arrival, pause and the look-ahead profile.

## Gestures overlay

The gesture `menu` is now the `⋮` button (not the search bar): update its `gesture_menu_*` strings and the zone in `tutorialPages.ts` (see `gestures-tutorial.md`). The overlay zones on the map are drawn in `screens/gov.jpg`.
