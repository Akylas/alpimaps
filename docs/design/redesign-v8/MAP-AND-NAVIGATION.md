# Map controls and navigation

Images: `screens/map.jpg` (rest), `screens/map-states.jpg` (5 states), `screens/nav.jpg`, `screens/nav-states.jpg`,
`screens/route.jpg`, `screens/prof.jpg`, `screens/symbol.jpg`, `screens/place.jpg`. Exact geometry: `reference-source/screens12.py`.
Sizes below are for a 390 pt wide screen. Sample text and numbers in the images are made up.

## The map at rest

| Where | What | Notes |
| --- | --- | --- |
| Top left | **Search button**, round (44 iOS, 48 Android/E-ink) | A button only, no field: search opens full screen anyway. Glass on iOS, tonal on Android. |
| Top right | **Main menu** `⋯`, round, same size | Tap = main menu. Long-press = map options (was the search bar's menu button). |
| Left, under the top bar | **Tools bar**, 48 wide, 40 high buttons (4 tools = 168) | Same `ButtonBar` `buttonSize` 40 as today: full screen, 3D, profile, routes. Compact on purpose. |
| Bottom left | List and layers, two small round buttons | Unchanged from today. |
| Bottom right | **Locate capsule**: travel mode half (bike) over the locate half | 48 wide (52 on Android). Tap = find me, long-press = watch. Travel mode half picks walk/bike/car/auto and is the profile used for directions. |
| Bottom right, left of the capsule | Scale bar | Back where it was. Not covered by anything. |

## Buttons that come and go

- **Bearing button** (top right, under `⋯`): only when the map is rotated (`currentMapRotation !== 0`). A compass needle turned by the map's bearing, so it cannot be mistaken for heading-up. Tap = back to north.
- **Directions button** (above the capsule): only when a place with a position is selected and not navigating. A turn arrow in a tinted diamond, the usual directions symbol. Not shown on a route sheet: its action row already has directions.
- **Heading-up** (upright arrow, above the capsule): only while *watching* location (not while querying, not while navigating). Tap = the map turns the way you face and the position dot becomes an arrow (`navigationModeStore`; the map also tilts when navigation mode is on, like car navigation). Outline = off, filled = on. The icon is the shape the dot takes (today `mdi-navigation` / `mdi-navigation-outline`).
- **Record** (red dot, above heading-up): same visibility. Tap = start recording a track (`RecordButtons`, `start_recording`).
- **Speed and altitude panel** (top, beside the tools bar): only while watching. A widget, not a bottom bar: the scale bar keeps its place.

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

## Map buttons under a bottom sheet (`route`, `prof`, `symbol`, `place`)

A selected place or route does **not** hide the map buttons. Top bar and tools bar stay where they are. List, layers
and the capsule ride **just above the sheet** (12 pt gap) and move with it. They fade out only when the sheet is dragged
high enough to cover them. The older design drew a different top tool strip on route sheets; it is gone.

## Navigation (`nav.jpg`, `nav-states.jpg`)

- **Maneuver banner** at the top (follows the theme), with speed and altitude: the separate speed panel and the search/menu buttons are not shown.
- **Tools bar stays on the left** under the banner (full screen, 3D, profile, routes). The real app already keeps it at `navigationRailTop`.
- **Navigation rail on the right**: compass/bearing (turns with the map), recenter (dimmed while the camera follows you, lit after you pan away, with a "Recenter" pill), more `⋯`.
- **More menu**: undo reroute, record track, navigation settings, settings, then *Stop navigation* apart in red (confirm in a dialog).
- **Panned away**: the locate capsule comes back above the dock so one tap re-engages the navigation camera (`askUserLocation` already does that while navigating).
- Bottom: the dock sheet with distance, ascent, arrival, pause and the look-ahead profile.

## Gestures overlay

The gesture `menu` is now the `⋯` button (not the search bar): update its `gesture_menu_*` strings and the zone in `tutorialPages.ts` (see `gestures-tutorial.md`). The overlay zones on the map are drawn in `screens/gov.jpg`.
