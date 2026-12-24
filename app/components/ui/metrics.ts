/** The gap of a floating map control to the screen edge and to its neighbours (UX rule 10). */
export const MAP_GAP = 8;
/** The side of a round map button: also the height of the search row. */
export const MAP_BUTTON = __ANDROID__ ? 48 : 44;
/** The width of the tools bar: 40 high buttons with 4 of air on each side. */
export const MAP_BAR_WIDTH = 48;
/** Where the controls under the search row start. */
export const MAP_TOP_ROW = MAP_GAP * 2 + MAP_BUTTON;
/** The locate capsule: as wide as a round button, with 4 of air for the glass. */
export const MAP_CAPSULE_WIDTH = MAP_BUTTON + 4;
/** The travel mode half of the capsule, over the location half (a square). */
export const MAP_CAPSULE_MODE_HEIGHT = 34;
/** The box of the directions diamond: the diamond itself is 10 smaller, turned by 45. */
export const MAP_DIRECTIONS_BUTTON = 44;
/** Room around a surface for the shadow it draws outside itself: a parent clips what is outside its own bounds. */
export const MAP_SHADOW = 6;
/** The results pager: the pill above the cards, the air under it, then the cards. The neighbours of the page show `RESULT_PAGER_PEEK`, `RESULT_PAGER_SPACING` apart. */
export const RESULT_PAGER_PILL = 32;
export const RESULT_PAGER_GAP = 10;
export const RESULT_PAGER_PEEK = 22;
export const RESULT_PAGER_SPACING = 10;
/** The place card (a route card, taller, would come with its own height). */
export const PLACE_CARD_HEIGHT = 162;
export const RESULT_PAGER_HEIGHT = RESULT_PAGER_PILL + RESULT_PAGER_GAP + PLACE_CARD_HEIGHT;
/** Where the cards end, from the bottom of the map: on iOS 6 into the band of the home indicator (28 from the screen edge on a 34 inset), elsewhere `MAP_GAP`. */
export function resultPagerBottom(): number {
    return bottomSafeInset() > 0 ? -6 : MAP_GAP;
}
/** How far the map buttons rise above the pager: its bottom, its height and 4 more, so they clear the pill by the 12 of a sheet. */
export function resultPagerRise(): number {
    return resultPagerBottom() + RESULT_PAGER_HEIGHT + 4;
}

/** The height of a `TabStrip`, for the page that pads its content under it (keep in step with `.ui-tab`). */
export const TAB_BAR_HEIGHT = 64;

/** The home indicator of iOS: a settings sheet reaches under it, so its list takes the inset back as padding. */
export function bottomSafeInset(): number {
    return __IOS__ ? (UIApplication.sharedApplication.keyWindow?.safeAreaInsets.bottom ?? 0) : 0;
}

/** The inset under the home indicator or the gesture bar: iOS reports it apart from the window inset (`windowBottom`, the Android one). */
export function bottomInset(windowBottom: number): number {
    return __IOS__ ? bottomSafeInset() : windowBottom;
}

/** The bottom padding of the list of a settings sheet: 10 and the system inset, so the last row clears the home indicator or the gesture bar. */
export function sheetListPadding(androidInset: number): number {
    return 10 + bottomInset(androidInset);
}

/** The room the native Android sheet keeps for its handle above the content: a sheet without header takes it back for its list. */
export const SHEET_HANDLE_ANDROID = 28;

/** The room under the handle of a settings sheet without a header, for its tabs (keep in step with `.bottomsheet.ui-settings-sheet`). */
export const SHEET_HANDLE_SPACE = __IOS__ ? 15 : SHEET_HANDLE_ANDROID;
