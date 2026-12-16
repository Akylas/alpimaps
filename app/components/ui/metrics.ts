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
/** The height of a `TabStrip`, for the page that pads its content under it (keep in step with `.ui-tab`). */
export const TAB_BAR_HEIGHT = 64;

/** The home indicator of iOS: a settings sheet reaches under it, so its list takes the inset back as padding. */
export function bottomSafeInset(): number {
    return __IOS__ ? (UIApplication.sharedApplication.keyWindow?.safeAreaInsets.bottom ?? 0) : 0;
}

/** The bottom padding of the list of a settings sheet: 10 and the system inset, so the last row clears the home indicator or the gesture bar. */
export function sheetListPadding(androidInset: number): number {
    return 10 + (__ANDROID__ ? androidInset : bottomSafeInset());
}

/** The room the native Android sheet keeps for its handle above the content: a sheet without header takes it back for its list. */
export const SHEET_HANDLE_ANDROID = 28;

/** The room under the handle of a settings sheet without a header, for its tabs (keep in step with `.bottomsheet.ui-settings-sheet`). */
export const SHEET_HANDLE_SPACE = __IOS__ ? 15 : SHEET_HANDLE_ANDROID;
