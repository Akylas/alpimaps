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

## Slope colours (all platforms, from the existing legend)

Light stroke `#2A9788 #B87E00 #D4511E #9E1B3A #6B7C8C`, dark stroke `#59C7B8 #F2C14E #F2763A #F0506E #8D9CAA`.
Fills are in `reference-source/tok.py` (`SLOPE_L`, `SLOPE_D`).
