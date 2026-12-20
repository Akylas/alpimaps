# Screens → code

Image = `screens/<name>.jpg`. The "Likely code" column is from reading the folder layout of `app/components`,
**verify before editing** (the design was made from the app's screens, not from reading each component).
Change things in `@shared` (`tools/app`) only knowingly: it is a submodule shared with other apps, and
`app/components/common/*` has drifted forks in both places.

| Image | Screen | Likely code | Notes |
| --- | --- | --- | --- |
| `map` | Map: search button, menu button, tools bar, locate capsule |  `map/Map.svelte`, `map/MapScrollingWidgets.svelte`, `map/ScaleView.svelte` | Glass only on the floating controls |
| `main-menu` | Main menu behind the top right `⋮` | `map/Map.svelte` (`showMapMenu`), the popover in `common/PanelPopover.svelte` | Quick switches, tools tiles, short list, footer. See `MAP-AND-NAVIGATION.md` |
| `transit-lines` | Transit lines popover behind the train button of the tools bar | `features/trains/TransitLinesPopover.svelte`, `settings/SettingsCheckbox.svelte` (no longer used here) | Lines here button, Hide, four toggle tiles. See `MAP-AND-NAVIGATION.md` |
| `transit-stop` | Bus or tram stop sheet | `features/trains/StopLinesBottomSheet.svelte`, `LineChip.svelte` | Countdown first, lines strip filters, not-running group. See `MAP-AND-NAVIGATION.md` |
| `transit-station` | Train station sheet, departures and arrivals | `features/trains/RailStationBottomSheet.svelte` | Clock first, track tile, cancelled and late states, follow bell |
| `transit-line` | Line page and timetable as pages of one sheet | `features/trains/LineDetails.svelte`, `LineTimesheet.svelte` | One sheet, one map. Hours view needs data work |
| `transit-journeys` | Journey results and detail | `features/trains/ItinerariesBottomSheet.svelte`, `JourneyOptions.svelte` | Leg bar, change pills, tight change warning |
| `transit-follow` | Following a train: bells on rows, train page, journey button, toasts | `features/trains/RailStationBottomSheet.svelte`, `rail.ts`, `TrainFollowService.ts`, `ItinerariesBottomSheet.svelte` | Android only, 3 trains max. See `MAP-AND-NAVIGATION.md` |
| `transit-followed` | Followed trains in the app: list, journey detail, change card (arrive and leave track, 5 states) | `features/trains/TrainFollowService.ts`, `trainFollow.ts`, new Following sheet | Android only. Track tile is the biggest element. Needs arrive and leave track in the follow model. See `MAP-AND-NAVIGATION.md` |
| `transit-widget` | Followed trains home screen widget | `plugin_train_widgets/.../TrainRemoteViews.kt`, `train_widget_row.xml`, `train_change.xml` | Track tile, change block with both tracks. Palette proposal: app tokens instead of `tf_*` |
| `transit-notification` | Followed trains notification, collapsed and expanded, change states | `TrainNotifier.kt`, `train_notification.xml`, `train_notification_big.xml` | Title starts with the track. Change at risk, missed, track changed, arrived, cancelled |
| `transit-entry` | Ways in to the Following view: map button badge, transit popover row, sheet footer row, widget and notification taps | `app/components/map/*` tools bar, `TransitLinesPopover.svelte`, `StopLinesBottomSheet.svelte`, `RailStationBottomSheet.svelte` | Android only |
| `transit-trainpage` | A train, followed or not, and a followed journey, as a full page with a map window (replaces the sheet pages of `transit-follow` and `transit-followed`) | `features/trains/RailStationBottomSheet.svelte` (train page), `ItinerariesBottomSheet.svelte`, `items/ItemInfo.svelte` as the model | Map visible and zoomable, expand to full screen, tap a stop to centre. Vehicle position to check |
| `legend` | Legend widget docked under the top right `⋮` button | `map/MapLegend.svelte`, `stores/legendStore.ts`, placement in `map/Map.svelte` | Well swatches, 44 close target, route colours first, fades, empty state. See `MAP-AND-NAVIGATION.md` |
| `routes` | How saved routes are drawn, unselected and selected, at four zooms | `app/assets/styles/inner.zip` (`items`, `items::selected`), `mapModules/ItemsModule.ts` | Proposal: bolder unselected, white outline with a see-through inside for selected. See `MAP-AND-NAVIGATION.md` |
| `results` | Search results and proposed routes as one pager on the map | `search/MapResultPager.svelte`, `search/PlaceCard.svelte`, `ui/FloatingCard.svelte`, `items/OpenStateChip.svelte` | Floating cards with 22 pt peek, pill and close above, place card and route card. Every result is a pin with the icon of its kind (not the ring dots of the board). Only the place card is built: the route card (proposed routes) is a later feature that fills the same `FloatingCard` shell. See `MAP-AND-NAVIGATION.md` |
| `menus` | Popover menus: actions of an item, share sub menu, choice menu | `utils/ui/index.common.ts` (`showActionsGrid`, `showPopoverMenu`), `common/OptionSelect.svelte`, `mapModules/itemActionOrder.ts` | Header, three big actions, one list, sub menu in place. See `COMPONENTS.md` |
| `plan-profile` | Profile settings popover of the route planner (Walk, Bike), in sections | `directions/DirectionsSettingsPopover.svelte`, `DirectionsPanel.svelte` (`showProfileSettings`, `used_settings`), `utils/routing.ts` (`getValhallaSettings`, `valhallaSettingLevel`) | Proposal: 4 sections, one open at a time, short titles, default tick, reset only on changed rows. See `COMPONENTS.md` |
| `map-states` | Map: locating, watching (just started / settled), place selected | `map/MapScrollingWidgets.svelte`, `map/LocationInfoPanel.svelte` | See `MAP-AND-NAVIGATION.md` |
| `layers` | Layers sheet: one sheet, four pages that slide (Layers, Add a layer, Layer settings, Offline data) | `layers/LayersMenu.svelte`, `layers/LayerOptionsBottomSheet.svelte`, `layers/OfflineDataSheet.svelte`, `CustomLayersModule.addSource` (`common/OptionSelect.svelte`) | Proposal: replaces four sheets that close each other. See `COMPONENTS.md` "Sheet with pages" |
| `place` | Place sheet | `map/LocationInfoPanel.svelte`, `bottomsheet/BottomSheetInfoView.svelte` | |
| `route`, `prof` | Route sheet, stats; profile shown |  `bottomsheet/RouteStatTiles.svelte`, `bottomsheet/BottomSheetInner.svelte` | Map buttons stay above the sheet, see `MAP-AND-NAVIGATION.md` |
| `prof` | Elevation profile | `chart/ElevationChart.svelte`, `chart/GradeLegend.svelte`, `chart/ProfileLegend.svelte` | |
| `nav-states` | Navigation: following, panned away, more menu | same | Tools bar left, navigation rail right |
| `symbol` | Route with a waymark symbol | `bottomsheet/BottomSheetInner.svelte` | Same map buttons as any route |
| `nav` | Navigation | `navigation/*` (`NavigationDock`, `NavigationCard`, `ManeuverView`) | |
| `plan` | Route planning panel | `directions/DirectionsPanel.svelte`, `styles/_directions.scss` | Open thread: undecided parts. Built: a docked `Surface kind="sheet" edge="top"` (glass on iOS 26), travel mode bar (`ChoiceBar`, the chosen mode names itself, carries the tune glyph = hold for its settings, and a dot when its settings are not the defaults), point pills (grip, name, eye, bin) with the route line on the left, swap, `OptionChip`s with a value meter (tonal = not the default), Get route filled + undo, redo, `⋮`, list caret as tonal round buttons, grabber. Not decided in the board, so kept as today: the caret toggles the points list (3 rows, 6 expanded), the collapsed strip, the options of a feature mode (transit), what a long press on a map or a place does |
| `rp` | Route page, closed | `items/ItemInfo.svelte` (route) | Title, map, stat tiles, trip strip, profile card with lens control, one card per feature |
| `rpo` | Route page, When panel open | same | Tap the departure button or the trip strip. Past times dimmed, star = best time, rain chip |
| `rpl` | Route page, looking at a time | same | Nothing is kept until *Leave at* |
| `rpp` | Route page, pace and stops | same | Two sliders folded under one line |
| `gov` | Gestures overlay on the map | `tutorial/*` replaced | See `gestures-tutorial.md` |
| `gpl` | Gestures overlay on a place | same | |
| `ii`, `iia` | Place / item info page (closed, all sections) | `items/ItemInfo.svelte` | Includes the new edit entry → `items/ItemEdit.svelte` |
| `edit` | Edit item | `items/ItemEdit.svelte`, `items/IconChooser.svelte` | |
| `lists` | Saved items and lists | `items/ItemsList.svelte` | |
| `search` | Search | `search/Search.svelte`, `search/SearchRow.svelte`, `search/SearchHistoryList.svelte`, `search/searchContent.ts` | Opened by the round search button (rule 6), a full-screen page over the map. Header: back button + field (glass on iOS, tonal on Android, outlined on E-ink). Under it two small filter chips (not drawn: *Around the selection*, only with a place selected, and *Sources*, which opens the switches of the places searched). Body, one of: *Recent searches* (label + Clear, one card of rows), *Results* (count label, one card of rows, floating *Show on map* button), or an empty state (glyph, title, one line) for nothing typed yet and for no result. Rows are `ui/Row` (icon tile, name, kind · address, distance, `⋮`). `search/SearchModal.svelte` (the directions point picker) is not this screen |
| `offline` | Offline data | `layers/OfflineDataSheet.svelte` | Now a page of the layers sheet (see `layers`) |
| `mapopts` | Map options | `map/MapOptions.svelte`, `map/StylePicker.svelte` | |
| `settings-sheet` | Tabbed settings sheet (component): header optional, tabs, quick switches (wrap past 4), sections | peak finder settings, `map/MapOptions.svelte`, `map/Terrain3DSettings.svelte` | See `COMPONENTS.md`. Map options and 3D terrain boards in the design still use their old layout |
| `pk` | Peak finder | `peaks/PeakFinder*.svelte` | |
| `as` | Astronomy | `astronomy/AstronomyView.svelte` | |
| `set` | Settings | `settings/Settings.svelte` + `Store*.svelte` | Rows follow rules 13, 17, 18 |
| `app` | Settings → Appearance | `settings/Settings.svelte` | |
| `uni` | Settings → Units | `settings/Settings.svelte` | |
| `dir` | Settings → Directions | `settings/Settings.svelte` (the `directions` page, rows of `ui/Row`). `directions/DirectionsSettingsPopover.svelte`, the settings of a travel mode opened by a hold on it, is not drawn | |
| `ter` | 3D terrain settings | `map/Terrain3DSettings.svelte` | |

Not drawn in v8 (see v7 for the look; same structure applies): peak-finder tabs/overlays, GPS and
sensor pages, style/symbol editors, plan state boards, route-page "when/all" states.
Gestures: see [`gestures-tutorial.md`](gestures-tutorial.md) (the tutorial screens are dropped).

## Shared building blocks to restyle first

`common/IconButton`, `Chip`, `Pill`, `SegmentBar`, `SwitchRow`, `TileToggle`, `CActionBar`, `ListItem`,
`PanelHeader`, `PanelPopover`, `settings/StoreSlider`. Restyling these (plus theme tokens in
`variables.ts` and `helpers/theme.ts`) moves most screens at once. Platform controls (switch, slider
on iOS) should render the system control.
