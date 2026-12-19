# Gestures: the overlay replaces the tutorial

Decision (user): **drop the gestures tutorial** (the schematic pages, the reference list and the one-time tips) and use one mechanism instead: **Main menu → Gestures on this screen**.

## How it works

1. The screen dims. A badge with the gesture glyph (tap, long press, swipe, drag) sits on every control that hides a gesture, and the control gets a thin outline. E-ink: no scrim, dashed outline for gestures not tried yet.
2. Tap a badge: a popover anchored to the control shows the gesture kind, the title and the text. The popover text is the existing `gesture_<id>_title` / `gesture_<id>_desc` strings.
3. A bar says *Gestures on this screen · N of M tried · tap a badge to read it*, with **Done**. A filled badge means the gesture was already used.
4. The list of zones per screen comes from the same registry as today (`tutorialPages.ts` zones, `enabled` guards included), so nothing is drawn twice and a new gesture appears as soon as it is registered.
5. The one cost: each real control must report its own bounds (today's zones are coordinates in a schematic 300×430 screen, which no longer exist).

Drawn in `screens/gov.jpg` (map) and `screens/gpl.jpg` (selected place). Other screens follow the same pattern.

Per the repo's working agreement: adding or changing a non-obvious interaction updates the registry and the `gesture_<id>_*` strings in `en.json` + `fr.json` in the same change. The `tutorial_page_<id>` strings and the schematic page parts become unused once the overlay ships.

## Gestures per screen (from the current registry)

### Map (`map`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `menu` | longPress | Menu button | Tap the menu button (top right) for the main menu. Long-press it for the map options. (Was the search bar's menu button: update the zone in `tutorialPages.ts` and the `gesture_menu_*` strings in `en.json` + `fr.json`.) |
| `side_buttons` | longPress | Side buttons | Long-press slopes, routes or 3D for their settings, and keep screen on for full brightness. |
| `follow` | longPress | Follow your position | Tap the location button to find yourself. Long-press it to keep following you, and again to stop. |
| `travel_mode` | tap | Pick how you travel | Tap the bike above the location button to choose walk, bike, car or auto (from the route), and to show or hide the side streets and the no-entry warnings. Long press it to see what it changes. |
| `style` | longPress | Map style | Tap the layers button for layers and overlays. Long-press it to pick another map style. |
| `speed_panel` | swipe | Speed and altitude panel | Tap the panel to center the map on you. Swipe it away to hide it, and bring it back from the main menu. |

### Layers (`layers`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `map_options` | longPress | Toggles and their settings | In the layers and map options sheets, long-press slopes, contours or routes for their settings. In map options, long-press a switch to reset it to the style default. |
| `reorder` | drag | Reorder layers | In the layers list, long-press a layer then drag it to change its order. |
| `layer_options` | longPress | Show, hide or remove a layer | In the layers list, tap a layer for its settings; long-press it to hide or show the layer, download an area, clear its cache or remove it. |
| `layer_swipe` | swipe | Remove a layer | In the layers list, swipe a layer you added sideways to reveal its remove button. |
| `page_back` | swipe | Back one page | In a sheet that opens pages (a layer's settings, a transit stop), swipe from its left edge to go back one page: the page follows your finger. |

### Selected place (`place`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `place_swipe` | swipe | Place header shortcuts | Swipe the header of a selected place sideways: one way zooms to it or locks it so other taps don't replace it, the other deletes a saved item. |
| `info` | longPress | Open in OpenStreetMap | Tap the info action to see the place details. Long-press it to open the place on openstreetmap.org. |
| `navigate` | longPress | Start recording | Long-press the start navigation button to start with the ride recorded, whatever the record setting says. |
| `elevation` | longPress | Route profile settings | Tap the profile action to see the elevation profile of a route. Long-press it to choose what the chart shows: grade colors, ascents, waypoints, smoothing. |
| `web` | longPress | Search the web | Tap the web action to open the place's website. Long-press it to search the web for the place instead. |
| `weather` | longPress | Open the weather app | Tap the weather action to check the weather here. Long-press it to open your weather app at this place. |
| `chart` | drag | Explore the profile | Drag along the elevation chart to read a point of the route in the card over the chart: tap it to put it away. Tap a red mark under the chart to see that steep part: the thicker the mark, the harder it is. Pinch to zoom in, the map follows the part of the route you're looking at. |
| `contact_copy` | longPress | Copy a phone or website | On a place's OpenStreetMap card, tap phone, website or email to use it, long-press to copy the value. |

### Route sheet (`route_sheet`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `route_icon` | tap | Focus the route | Tap the route title, icon or symbol to centre the map on the whole route. |
| `sheet_collapse` | drag | Give the map the room | Drag the sheet up to the profile: the header fades and the map takes the room it frees. The distance, duration, ascent and descent then read in the profile card. |
| `time_tile` | tap | Leave now | When the departure has gone by, the duration tile is outlined in red and shows the time it left. Tap it for an explanation and a button to leave now: the times are set to the current time and the weather and sun are read again. A long press opens the When panel to plan another time. |
| `lens_menu` | longPress | Lens settings and refresh | Long press a lens in the bar to open its settings, or to read its data again. |
| `lens_more` | tap | List what a lens found | When the line under the lens bar ends with an arrow, tap it to list what the lens found: for the climbs, each climb and the steep sections. Tap a row to see it on the route. |

### Route page (`route_page`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `sun_chip` | tap | What a chip says | Tap a sun or moon chip on the route page to read what it means, and where on the ride it falls. |
| `when_now` | longPress | Leave now | Long press the departure button at the bottom of the route page to move the departure to now: the times are set to the current time and the weather and sun are read again. A tap opens the When panel to plan a departure. A ride you did keeps its recorded times: its panel offers to plan it again. |

### Routes (`routes`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `profile` | longPress | Transport mode settings | Long-press a transport mode to adjust its route settings. |
| `route_options` | longPress | Exact route options | Long-press an option like highways, tolls, roads or hills to set its exact value with a slider. |
| `recompute` | longPress | Recompute the route | Long-press the route button to force a new computation. |
| `panel_handle` | swipe | Shrink the panel | Once a route is computed, swipe the handle up or tap it to give the map the room; swipe down to bring the panel back. |
| `route_drag` | drag | Drag the route | Once the route is computed, press and hold a point of the line until it dims, then drag to add a waypoint where you drop it. Long routes show straight lines and compute on release. Moving right away pans the map. |
| `waypoint` | longPress | Add a waypoint | While planning a route, long-press the map to add a waypoint. |

### Journeys (`journeys`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `journey_now` | longPress | Leave now | In the journeys, tap the time chip to pick another time. Long-press it to go back to now. |
| `journey_menu` | longPress | Actions of a journey | Tap a journey to read it leg by leg. Long-press it to open it, see it on the map, get tickets or follow its trains. (Was the three-dot button of the row.) |

### Navigation (`navigation`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `nav_summary` | tap | Done or left | While navigating, tap the figures at the top of the dock to see the distance and climb done, and the moving time, instead of what is left. |
| `nav_pages` | swipe | Dock pages | While navigating, swipe the data under the main figures left or right to change page: the climb, the next stretch of profile, the weather ahead, the trip. Order and pages are in the navigation settings. |
| `nav_lens` | tap | Lens of the profile | On the profile page of the dock, tap the profile to read it in the next lens: climbs, weather, sun... The map follows. |
| `end_navigation` | longPress | End navigation | While navigating, long-press the pause button to stop. You will be asked to confirm. |

### Lists and settings (`lists`)

| Gesture | Kind | Title | Text |
| --- | --- | --- | --- |
| `tabs` | swipe | Switch between routes and markers | In the items list, swipe sideways to switch between routes and markers. |
| `select` | longPress | Select several items | In a list of items, long-press one to select it, then tap others to add them. |
| `data_folder` | longPress | Reset the items folder | In the settings, long-press the items data folder to go back to the default one. |
| `tile_server` | longPress | Copy the tile server address | In the main menu, long-press the tile server entry to copy its URL. |
