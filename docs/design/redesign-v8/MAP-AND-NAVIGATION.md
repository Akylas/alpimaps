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

## Transit: stops, stations, lines, timetable, journeys (`screens/transit-stops.jpg`, `transit-line.jpg`, `transit-journeys.jpg`, boards `Screen_transit_stops`, `Screen_transit_line`, `Screen_transit_journeys`)

Redrawn from `features/trains/` (`StopLinesBottomSheet`, `RailStationBottomSheet`, `LineDetails`, `LineTimesheet`, `ItinerariesBottomSheet`, `LineChip`). Names, lines and times on the boards are samples. Generators: `reference-source/screens22.py` (shared parts, stop, station), `screens23.py` (line, timetable), `screens24.py` (journeys).

**One sheet with pages.** Today a row closes the sheet (`closeBottomSheet()`) and `navigate()`s to a full page, `LineDetails` with its own second `MassifMap` and cloned layers, then another page for `LineTimesheet`. Same rule as Layers (see "Sheet with pages" in `COMPONENTS.md`): stop sheet, line page, timetable and stop page are pages of one sheet, back arrow at the left of the header, swipe down closes all, same height, the main map above stays live and draws the line (no second map). Needs the sheet to host pages instead of the `navigate()` calls: this is the biggest code change of the proposal.

**Stop sheet (bus, tram).** Countdown is the big number (`1 min`, `Now`, the clock past 60 min), the clock under it, `+n` for a delay. Line chip first because you scan for your line, headsign, then the next three times. The lines strip filters (it opened the line page before); lines with nothing left today stay in the list under "Not running now" / "Nothing more tonight" with their first departure tomorrow, `lines` already holds them. The per-row map icon goes: the row opens the line page.

**Station sheet (train).** Clock leads (you plan around a train), "in n min" under it when soon, `+n` when late. Departures / Arrivals is a segmented control. Product chip and train number under the destination, operator after. **Track** is a 46×50 tile on the right (was 15 px bold text). Cancelled: time and destination struck through, "Cancelled", tile dimmed. Bell on arrivals only (`trainFollowSupported`), filled when followed.

**Live vs timetable.** Live time: live dot (`broadcast` glyph) and full-ink number. Timetable only: no dot and the number in secondary ink. The footer says so (replaces the `scheduled_times_only` note). Delay is `+n` red on colour screens and a boxed bold `+n` on E-ink, never colour alone.

**Line page.** Header: line chip, destination bold, origin small, swap direction. A labelled **Timetable** button comes first in the facts row (the calendar-clock icon in the action bar did not say what it was); the facts scroll sideways rather than wrap. Your stop is tinted and says "Your stop". A tapped stop moves the map there and opens its row with the next times and an "All departures here" button (replaces the per-row bus-clock icon), which pushes the stop page.

**Timetable.** Day and start time are two chips (were two pills plus chevrons). Two views: **At this stop** (new, hours down, minutes across, next filled, past faded, cancelled struck, needs the day of trips at one stop: `getLineTimesheet` asked for several pages) and **Whole line** (the current grid: stop names pinned while trips scroll sideways, a header per trip with its start time, the next trip tinted and named, `|` where a trip skips a stop, Earlier / Later buttons beside the swipe).

**Journeys.** Results: one bar per journey, a block per leg as long as the leg lasts (walking dashed with a person, a line in its feed colour, none: tint). Under it, in words: Fastest, direct or n changes, leaves in n min, track, lateness, Tight change. Now / Leave at are chips under the title (`JourneyOptions`); the three-dot menu of each row becomes a long press. Detail: times in a column on the left, line in the middle, one card per leg, dashed walks with distance, a pill under a change station with the time to change (clock) or a warning triangle and the word "tight" below 8 min (threshold is mine, `layoverColor` colours it today).

Open points: the hours view needs data work; whether Fastest / Tight are computed in the app; whether the long press replaces the row menu.

### Following a train (`screens/transit-follow.jpg`, board `Screen_transit_follow`; also bells on `transit-stops.jpg`)

Today following is Android only (`trainFollowSupported`: a home screen widget and notifications), at most `MAX_FOLLOWS = 3`, a bell on **arrival** rows only, and for a train picked on the map one small `rail_trip_follow` item button; a departure can be followed (`departureItinerary`, `followItinerary`) but only from that map selection. Proposal:

- **A bell on every row**, departures too (follows the train from here to its terminus, `followItinerary`), arrivals as now (`followArrival`). Cancelled rows get a dimmed bell. No bell on iOS, where nothing can follow a train.
- **A followed row is tinted** with a filled bell, and the footer counts: "Following 2 of 3 trains · to the terminus".
- **The train is a page of the sheet** (as the line page), opened from a row, instead of closing the sheet and selecting the path on the map: status first (on time or +n min late, live dot, track tile), then a full width **Follow this train** button (primary) that becomes tonal **Following · tap to stop**, with one line of what you get (notified at 2 and 15 min late and if cancelled, from `LATE_MINUTES` and `VERY_LATE_MINUTES`) and the count out of 3. Then facts and the stops.
- **Toasts:** following shows "Following TER 96601 to Lyon Part-Dieu" with **Undo**; a 4th follow says "You can follow 3 trains. Stop following one first." (`train_follow_limit`). Tinted rows are the way to drop one, no manage screen.
- **Journey detail:** the header bell becomes a labelled **Follow this journey** / **Following · tap to stop** button (`followItinerary` of the whole journey), under the header.
- Buses and trams are not followable: the feeds behind it are the train ones.
Open points: the train page replaces `showRailTrip`'s map selection, so the path button of its header must keep showing the train on the map; the strings are new.

### Followed trains: list, change card, widget, notification, entry points (`screens/transit-followed.jpg`, `transit-widget.jpg`, `transit-notification.jpg`, `transit-entry.jpg`; boards `Screen_transit_followed`, `Screen_transit_widget`, `Screen_transit_notif`, `Screen_transit_entry`)

Today a followed train is only seen in the widget and the notifications (`plugin_train_widgets/platforms/android`: `TrainRemoteViews.kt`, `TrainNotifier.kt`, `TrainItinerary.kt`, layouts `train_widget_row.xml`, `train_notification.xml`, `train_notification_big.xml`, `train_change.xml`). The track is a 12sp word in the subtitle ("track B") and a change shows only the next train, the time and the minutes. Android only, `MAX_FOLLOWS = 3`. Proposal:

- **The track is the biggest thing of a followed train.** A tile (`TRACK` over the value, 70x78 in the widget, 92x100 in the expanded notification, 84x92 in the app) replaces the subtitle word. On board the tile becomes `ARRIVE` + the arrival track. A track not announced yet is a dashed tile with a dash, never an empty one.
- **Change card, one component everywhere** (app, widget, notification): `ARRIVE hh:mm · Track n` -> `LEAVE hh:mm · Track m`, the product chip on the leave side, a pill with the time you have (`11 min`, `6 min · was 11` at risk, `Missed`) and one hint line in words. A changed leaving track fills that tile (inverted on e-ink) and keeps the old track struck through. Missed dims the lost train and offers **Re-plan** (the widget has the button today).
- **In-app Following view**, one sheet with pages (as Layers and the line page): list (one card per followed train or journey: line chip and number, status pill with a word and a glyph, `Leaves in n min` as the big number, scheduled time struck through when late, the track tile, an origin-to-destination bar with a dot per change, Details and Stop following) and a detail page (status line, timeline of the journey with the change card between the legs, filled bell in the header to stop following).
- **Widget**: same structure as today (header, rows with a status strip, change block under a journey row) with the track tile, the countdown as the row heading and the change block. Remove (X) leaves the widget, it sat next to the track: stop following is in the app. Today the widget uses its own `tf_*` purple palette; the boards use the app tokens, so aligning them is part of the proposal (colours in `values/colors.xml` and `values-night`).
- **Notification**: the title starts with the track (`Track B · 18:38 +7 min`), a small track tile on the right when collapsed, the big tile, clock, progress bar, Open and Stop following when expanded. Change states: `Next: change at ...` with both tracks, `Change at risk`, `Change missed` (Re-plan), `Leaving track changed to n` (alerts), then `Arrived · ... on track n` and `Cancelled`.
- **Entry points** (none exists today): a count badge (1 to 3, hidden at zero) on the transit button of the tools bar; a **Following** row on top of the transit popover (`Following · 2 of 3 trains`, next train and its track); the same row in the footer of the stop and station sheets, in place of the small count text; the widget header opens the list, a widget row or the notification opens that train or journey (the change card for a change). iOS keeps the plain button.

Data to check: the arrive track is the `track` of the destination place of leg n, the leave track the `track` of the origin place of leg n+1 (`TransitousPlace.track`); the follow model keeps one `track` per leg (the departure one) and the arrival one for `ArrivalModel`, so an itinerary follow has to store both (not verified: the files were not read in the last pass). Arrival track on board needs the destination track. New strings: `Following · n of 3 trains`, `Next:`, `ARRIVE`, `LEAVE`, `Change at %s`, `Change platform: arrive on %1$s, leave from %2$s`, `Tracks not announced yet`. Sample trains, tracks and times on the boards are invented.

### The train as a full page, with its own map (`screens/transit-trainpage.jpg`, board `Screen_transit_trainpage`)

Supersedes the train page and the followed journey detail drawn as sheet pages (`transit-follow.jpg`, `transit-followed.jpg`): a sheet covers the map, so you cannot zoom it to see the stops or where the train is. The train, followed or not, and a followed journey are a **full page like the item details page** (`items/ItemInfo.svelte`): top bar (back, line chip, destination, number and operator, `⋮`), a map window of about 210 high with an expand button and a re-centre on the train button, then scrolling content.

- **Map window:** the path with a dot per stop, the stop you board larger, the train as a marker with a halo between two stops (path behind it dim, path ahead solid), a tapped stop ringed. Pinch or pan to zoom in place; expand gives the page to the map (stop names as tags, a card with next stop, delay, `ARRIVE` track and the follow button). The train position needs the realtime vehicle position or an interpolation from the stop times (not verified in the feed).
- **Content:** status block (countdown or delay, next stop, track tile), **Follow this train** / **Following · tap to stop**, then the stops with times and the track at the ends; passed stops dimmed, a line saying where the train is. A tapped stop row centres the map on it.
- **Followed journey:** both trains in two colours on the map with the change station ringed, status of the train you board, the change card (arrive and leave tracks), then the legs; Show on map on a leg centres the map window on it.
- Android only for the follow controls; iOS has the same page without them. The page is pushed over the map (like the item details), so the map you left keeps its state.
