import { describe, expect, it, vi } from 'vitest';
import { PEAK_FINDER_TABS, peakFinderSettingRows, peakFinderTabRows } from './peakFinderSettingRows';

// the stores are not under test: any export of them is an empty object
vi.mock('~/stores/terrainStore', () => new Proxy({}, { get: () => ({}), has: () => true }));
vi.mock('~/helpers/formatter', () => ({ formatDistance: String }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));

const settings = (rows: { type: string }[]) => rows.filter((row) => row.type !== 'sectionheader');

describe('peakFinderTabRows', () => {
    it('puts every setting of the settings screen in a tab, once', () => {
        const inTabs = PEAK_FINDER_TABS.flatMap((tab) => settings(peakFinderTabRows(tab.id)));
        expect(inTabs).toHaveLength(settings(peakFinderSettingRows()).length);
        expect(new Set(inTabs).size).toBe(inTabs.length);
    });

    it('opens a tab on its first setting, not on a header that repeats the tab', () => {
        for (const tab of PEAK_FINDER_TABS) {
            expect(peakFinderTabRows(tab.id)[0].type).not.toBe('sectionheader');
        }
    });

    it('keeps the header of a second section: the relief rows are under the look', () => {
        const titles = (look) => peakFinderTabRows('look', look).filter((row) => row.type === 'sectionheader').map((row) => row.title);
        expect(titles('relief')).toEqual(['relief']);
        expect(titles('realistic')).toEqual([]);
    });

    it('holds the time of the sky in the sky tab only', () => {
        expect(peakFinderTabRows('sky').map((row) => row.type)).toContain('suntime');
        expect(peakFinderTabRows('view').map((row) => row.type)).not.toContain('suntime');
    });
});
