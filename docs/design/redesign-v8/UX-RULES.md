# UX rules (from the design, boards v7 "rules")

These apply to both v7 and v8. Numbers are px/dp as drawn in the mockups.

## 1. Persistent surfaces are docked

Bottom sheets and the directions panel touch the screen edge: radius on the free side only, no side or bottom margin, because they scroll. Floating cards are for map controls only.

## 2. Every long press announces itself

Three layers, in order: a permanent cue on the control (tune glyph, value meter, grip), a one-time tip the first time it matters, and press feedback while holding. A hold-only gesture is never the only way to a primary action.

## 3. Tap does the common thing, hold refines it

Tap switches or selects. Hold opens the exact value or the settings of that same thing. A tile or pill with a hold carries the tune glyph; one without carries none.

## 4. A value is readable, never only a colour or opacity

Show it as a number, a meter or a label. On is a fill plus a bold label, and on Android a check. Today some option values are only the pill's opacity.

## 5. Settings sit behind a gear in the action bar

A list shows its items. Its settings are one gear button in the action bar, not rows under the list. Same for every page that has options of its own.

## 6. Search is a button

A round search button at the top left of the map, the main menu `⋮` round at the top right, and no field between them so the map keeps its space. Tapping search opens the full-screen search on every platform. List screens (items, settings) keep their own search field in the bar.

## 7. One primary action per surface

One filled button. The others are tonal, outline or text. A destructive action uses the danger style, is confirmed in a dialog and is never the primary one.

## 8. Overlays are anchored and dimmed

A popover belongs to the control that opened it (arrow on iOS and e-ink) over an 18 % scrim, none on e-ink. A dialog is only for a confirmation. Menus open from their button.

## 9. Unavailable is dimmed, not hidden

A control that cannot act yet stays in place at 38 %: Get route with one waypoint, undo and redo, swap. The layout does not move when it comes back.

## 10. Targets and spacing

44 on the map, 40 in bars and panels, 32 compact. 8 between neighbours, 16 to the screen edge on sheets, 8 for floating map controls.

## 11. E-ink: outline, fill, no alpha, no motion

Black and white only. Selection is a black fill, a label is bold, a surface is outlined 1.5. Animations are instant and the tip is a dashed outline. No translucent chips on the panorama.

## 12. Design what exists, mark what is proposed

A screen shows the app's own controls, data and strings. Anything new is labelled as a proposal in the board or the thread. Sample values are mine and marked as such.

## 13. A settings row says what is inside

Icon, title, then one line naming what the page holds. A row that shows a value (language) puts it before the chevron. A row never shows a switch and a page link together.

## 14. The current choice is named and marked

In a picker the current option is ringed and checked, and the sheet subtitle says its name. Selecting it again changes nothing.

## 15. Forms end in Cancel and Save

Both stay at the bottom edge while the fields scroll. Save is faded until something changes and is the only filled button. Leaving with changes asks first.

## 16. A row keeps its padding

Rows have a minimum height, never a fixed one: 11 top and bottom on iOS, 12 on Android and e-ink, 16 on the sides. A long title or line wraps and the row grows. Nothing is clipped and the padding never shrinks.

## 17. A page is labels over groups

Every block is a 13 px section label over one group: 6 between them, 14 of air above the label (18 on Android), 12 to the screen edge, 16 inside the group. A control such as a segmented bar sits in a group too. No title inside a card.

## 18. A value is a chip on the right

The current value of a setting is a chip at the end of its row. A caret on the chip means it opens a menu (four or more choices, or long names); a slider row has a plain chip over its track. Two or three short choices are a segmented control under the row instead. A switch never has a chip. A slider row keeps its info glyph on the title line and its settings button after the chip, so the slider keeps the full card width (see COMPONENTS.md, Slider row).

## 19. Gestures are taught on the screen they live on

Gestures are not taught on a screen of their own. Main menu → Gestures on this screen dims the screen and puts a badge with the gesture glyph on every control that hides a gesture; tap a badge to read it. The list comes from one registry (the gesture strings), so a new gesture shows up as soon as it is registered and nothing is drawn twice.

## 20. A title that acts is a button; on and off are tiles or switches

A line that starts something ("Lines here") is a button, not a heading and not a list row. Check boxes are not used: a choice that is on or off is a
switch in a settings row, or a toggle tile (icon over one word, filled when on) when there are three to eight of them in a popover or a sheet.

