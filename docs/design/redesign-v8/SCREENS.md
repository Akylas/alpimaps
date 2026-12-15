# Screens → code

Image = `screens/<name>.jpg`. The "Likely code" column is from reading the folder layout of `app/components`,
**verify before editing** (the design was made from the app's screens, not from reading each component).
Change things in `@shared` (`tools/app`) only knowingly: it is a submodule shared with other apps, and
`app/components/common/*` has drifted forks in both places.

| Image | Screen | Likely code | Notes |
| --- | --- | --- | --- |
| `map` | Map: search button, menu button, tools bar, locate capsule |  `map/Map.svelte`, `map/MapScrollingWidgets.svelte`, `map/ScaleView.svelte` | Glass only on the floating controls |
| `map-states` | Map: locating, watching (just started / settled), place selected | `map/MapScrollingWidgets.svelte`, `map/LocationInfoPanel.svelte` | See `MAP-AND-NAVIGATION.md` |
| `layers` | Layers menu | `layers/LayersMenu.svelte`, `layers/LayerOptionsBottomSheet.svelte` | |
| `place` | Place sheet | `map/LocationInfoPanel.svelte`, `bottomsheet/BottomSheetInfoView.svelte` | |
| `route`, `prof` | Route sheet, stats; profile shown |  `bottomsheet/RouteStatTiles.svelte`, `bottomsheet/BottomSheetInner.svelte` | Map buttons stay above the sheet, see `MAP-AND-NAVIGATION.md` |
| `prof` | Elevation profile | `chart/ElevationChart.svelte`, `chart/GradeLegend.svelte`, `chart/ProfileLegend.svelte` | |
| `nav-states` | Navigation: following, panned away, more menu | same | Tools bar left, navigation rail right |
| `symbol` | Route with a waymark symbol | `bottomsheet/BottomSheetInner.svelte` | Same map buttons as any route |
| `nav` | Navigation | `navigation/*` (`NavigationDock`, `NavigationCard`, `ManeuverView`) | |
| `plan` | Route planning panel | `directions/DirectionsPanel.svelte` | Open thread: undecided parts |
| `rp` | Route page, closed | `items/ItemInfo.svelte` (route) | Title, map, stat tiles, trip strip, profile card with lens control, one card per feature |
| `rpo` | Route page, When panel open | same | Tap the departure button or the trip strip. Past times dimmed, star = best time, rain chip |
| `rpl` | Route page, looking at a time | same | Nothing is kept until *Leave at* |
| `rpp` | Route page, pace and stops | same | Two sliders folded under one line |
| `gov` | Gestures overlay on the map | `tutorial/*` replaced | See `gestures-tutorial.md` |
| `gpl` | Gestures overlay on a place | same | |
| `ii`, `iia` | Place / item info page (closed, all sections) | `items/ItemInfo.svelte` | Includes the new edit entry → `items/ItemEdit.svelte` |
| `edit` | Edit item | `items/ItemEdit.svelte`, `items/IconChooser.svelte` | |
| `lists` | Saved items and lists | `items/ItemsList.svelte` | |
| `search` | Search | `search/Search.svelte`, `search/SearchModal.svelte` | Opened by the round search button (rule 6) |
| `offline` | Offline data | `layers/OfflineDataSheet.svelte` | |
| `mapopts` | Map options | `map/MapOptions.svelte`, `map/StylePicker.svelte` | |
| `pk` | Peak finder | `peaks/PeakFinder*.svelte` | |
| `as` | Astronomy | `astronomy/AstronomyView.svelte` | |
| `set` | Settings | `settings/Settings.svelte` + `Store*.svelte` | Rows follow rules 13, 17, 18 |
| `app` | Settings → Appearance | `settings/Settings.svelte` | |
| `uni` | Settings → Units | `settings/Settings.svelte` | |
| `dir` | Settings → Directions | `directions/DirectionsSettingsPopover.svelte` | |
| `ter` | 3D terrain settings | `map/Terrain3DSettings.svelte` | |

Not drawn in v8 (see v7 for the look; same structure applies): peak-finder tabs/overlays, GPS and
sensor pages, style/symbol editors, plan state boards, route-page "when/all" states.
Gestures: see [`gestures-tutorial.md`](gestures-tutorial.md) (the tutorial screens are dropped).

## Shared building blocks to restyle first

`common/IconButton`, `Chip`, `Pill`, `SegmentBar`, `SwitchRow`, `TileToggle`, `CActionBar`, `ListItem`,
`PanelHeader`, `PanelPopover`, `settings/StoreSlider`. Restyling these (plus theme tokens in
`variables.ts` and `helpers/theme.ts`) moves most screens at once. Platform controls (switch, slider
on iOS) should render the system control.
