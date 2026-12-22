const LARGE_SCREEN_MIN_WIDTH = 600;
// the item sheet is full width at the smallest large window, then takes this share of each extra dip
const LARGE_SHEET_GROWTH = 0.6;
const LARGE_SHEET_MAX_WIDTH = Number.MAX_SAFE_INTEGER;
// the widest the map buttons and the scale reach in from a screen edge
const WIDGETS_EDGE_WIDTH = 220;

/** Large screen (Mac window, tablet): the item sheet is a centered column, not full width. */
export function itemSheetLayout({ catalyst, isLandscape, isNavigating, windowSize }: { catalyst: boolean; isLandscape: boolean; isNavigating: boolean; windowSize: { width: number; height: number } }) {
    const shortSide = Math.min(windowSize.width, windowSize.height);
    // the window store only follows a Mac window: elsewhere the width comes from the orientation
    const windowWidth = catalyst ? windowSize.width : isLandscape ? Math.max(windowSize.width, windowSize.height) : shortSide;
    const largeScreen = (catalyst ? windowWidth : shortSide) >= LARGE_SCREEN_MIN_WIDTH;
    const largeSheetWidth = Math.round(Math.min(windowWidth, LARGE_SCREEN_MIN_WIDTH + Math.max(0, windowWidth - LARGE_SCREEN_MIN_WIDTH) * LARGE_SHEET_GROWTH, LARGE_SHEET_MAX_WIDTH));
    const itemSheetWidth = largeScreen ? largeSheetWidth : isLandscape ? Math.max(windowSize.width / 2, 400) : windowSize.width;
    // the map buttons sit on both edges: once the column leaves them room, the sheet cannot cover them
    const widgetsClearOfSheet = !isNavigating && largeScreen && (windowWidth - largeSheetWidth) / 2 >= WIDGETS_EDGE_WIDTH;
    return { itemSheetWidth, largeScreen, widgetsClearOfSheet };
}

/** Landscape navigation: banner and bar share a left column. */
export function landscapeColumnWidth(windowWidth: number) {
    return Math.round(Math.min(Math.max(windowWidth * 0.42, 320), 460));
}

/** How much of the map widgets show for a sheet translation (negative: raised) when the sheet fades nothing itself. */
export function widgetsFadeOpacity(translation: number) {
    if (translation >= -300) {
        return 1;
    }
    return Math.max(0, 1 - (-translation - 300) / 30);
}
