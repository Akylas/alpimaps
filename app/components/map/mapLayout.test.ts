import { describe, expect, it } from 'vitest';

import { itemSheetLayout, landscapeColumnWidth, widgetsFadeOpacity } from './mapLayout';

const layout = (windowSize: { width: number; height: number }, overrides = {}) => itemSheetLayout({ catalyst: false, isLandscape: false, isNavigating: false, windowSize, ...overrides });

describe('itemSheetLayout', () => {
    it('keeps the sheet full width on a phone in portrait', () => {
        expect(layout({ width: 390, height: 844 })).toEqual({ itemSheetWidth: 390, largeScreen: false, widgetsClearOfSheet: false });
    });

    it('gives the sheet half the width, at least 400, on a phone in landscape', () => {
        expect(layout({ width: 844, height: 390 }, { isLandscape: true }).itemSheetWidth).toBe(422);
        expect(layout({ width: 700, height: 390 }, { isLandscape: true }).itemSheetWidth).toBe(400);
    });

    it('makes the sheet a column on a tablet: full width at 600, 60% of each extra dip after', () => {
        expect(layout({ width: 600, height: 900 })).toMatchObject({ itemSheetWidth: 600, largeScreen: true });
        expect(layout({ width: 834, height: 1194 })).toMatchObject({ itemSheetWidth: 740, largeScreen: true });
    });

    it('reads the width of the window, whatever its orientation, on a Mac', () => {
        expect(layout({ width: 1000, height: 700 }, { catalyst: true })).toMatchObject({ itemSheetWidth: 840, largeScreen: true });
        expect(layout({ width: 500, height: 900 }, { catalyst: true })).toMatchObject({ itemSheetWidth: 500, largeScreen: false });
    });

    it('frees the map buttons once the column leaves them 220 on each side, outside navigation', () => {
        // 1200 wide: the column takes 600 + 360 = 960, 120 left on each side
        expect(layout({ width: 1200, height: 800 }, { catalyst: true }).widgetsClearOfSheet).toBe(false);
        // 1600 wide: the column takes 1200, 200 each side; 1700: 1260 and 220
        expect(layout({ width: 1600, height: 900 }, { catalyst: true }).widgetsClearOfSheet).toBe(false);
        expect(layout({ width: 1700, height: 900 }, { catalyst: true }).widgetsClearOfSheet).toBe(true);
        expect(layout({ width: 1700, height: 900 }, { catalyst: true, isNavigating: true }).widgetsClearOfSheet).toBe(false);
    });
});

describe('landscapeColumnWidth', () => {
    it('takes 42% of the width, between 320 and 460', () => {
        expect(landscapeColumnWidth(600)).toBe(320);
        expect(landscapeColumnWidth(844)).toBe(354);
        expect(landscapeColumnWidth(1400)).toBe(460);
    });
});

describe('widgetsFadeOpacity', () => {
    it('shows the widgets until the sheet is 300 up, then fades them over 30', () => {
        expect(widgetsFadeOpacity(0)).toBe(1);
        expect(widgetsFadeOpacity(-300)).toBe(1);
        expect(widgetsFadeOpacity(-315)).toBe(0.5);
        expect(widgetsFadeOpacity(-330)).toBe(0);
        expect(widgetsFadeOpacity(-600)).toBe(0);
    });
});
