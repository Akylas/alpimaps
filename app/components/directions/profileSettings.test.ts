import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getString: (_key: string, fallback: string) => fallback, setString: vi.fn(), remove: vi.fn() },
    Color: class {}
}));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));

const { buildSettingRow, formatSettingValue, fromSliderValue, profileSections, settingCaptions, settingPosition, toSliderValue } = await import('./profileSettings');

describe('profileSections', () => {
    it('puts every setting a profile has in a section, once', () => {
        const walk = profileSections('pedestrian').flatMap((section) => section.keys);
        expect(new Set(walk).size).toBe(walk.length);
        // the 15 sliders of Walk
        expect(walk).toHaveLength(15);
        expect(walk).toContain('step_penalty');
        const bike = profileSections('bicycle').flatMap((section) => section.keys);
        expect(bike).toContain('exclude_unpaved');
        expect(new Set(bike).size).toBe(bike.length);
    });
});

describe('the slider of a setting', () => {
    it('draws a factor or a penalty reversed: the right end is the more wanted one', () => {
        expect(settingPosition('driveway_factor', 20)).toBe(0);
        expect(settingPosition('driveway_factor', 0)).toBe(1);
        // a penalty too, away from the middle of its range where reversed or not gives the same
        expect(settingPosition('step_penalty', 5)).toBe(0.75);
        expect(settingPosition('non_network_penalty', 15)).toBe(0.25);
        expect(settingPosition('use_roads', 0.25)).toBe(0.25);
    });

    it('is the position in the setting own range', () => {
        // use_hills runs from -20 to 1
        expect(settingPosition('use_hills', -20)).toBe(0);
        expect(settingPosition('use_hills', 1)).toBe(1);
        expect(settingPosition('walking_speed', 4.5)).toBeCloseTo(0.184, 3);
    });

    it('goes to the native slider in whole steps and comes back to the value', () => {
        for (const [key, value] of [
            ['walking_speed', 4.5],
            ['use_hills', -4],
            ['use_roads', 0.25],
            ['walkway_factor', 0.8],
            ['driveway_factor', 20],
            ['step_penalty', 10],
            ['avoid_bad_surfaces', 0.75],
            ['max_hiking_difficulty', 4]
        ] as const) {
            const slider = toSliderValue(key, value);
            expect(Number.isInteger(slider)).toBe(true);
            expect(fromSliderValue(key, slider)).toBeCloseTo(value, 6);
        }
    });

    it('reverses the native slider of a factor, and keeps the track in range', () => {
        const wanted = toSliderValue('driveway_factor', 0);
        const avoided = toSliderValue('driveway_factor', 20);
        expect(wanted).toBeGreaterThan(avoided);
        expect(toSliderValue('use_roads', 7)).toBe(toSliderValue('use_roads', 1));
    });
});

describe('formatSettingValue', () => {
    it('says the unit of the setting', () => {
        expect(formatSettingValue('walking_speed', 4.5)).toBe('4.5 km/h');
        expect(formatSettingValue('cycling_speed', 18)).toBe('18.0 km/h');
        expect(formatSettingValue('max_hiking_difficulty', 6)).toBe('T6');
        expect(formatSettingValue('driveway_factor', 20)).toBe('×20');
        expect(formatSettingValue('walkway_factor', 0.8)).toBe('×0.8');
        expect(formatSettingValue('step_penalty', 10)).toBe('10');
    });

    it('keeps one decimal at least, a proper minus, and no noise', () => {
        expect(formatSettingValue('use_roads', 0.25)).toBe('0.25');
        expect(formatSettingValue('weight', 0)).toBe('0.0');
        expect(formatSettingValue('use_hills', -4)).toBe('−4.0');
        expect(formatSettingValue('use_living_streets', 0.1)).toBe('0.1');
        expect(formatSettingValue('avoid_bad_surfaces', 5)).toBe('5');
    });
});

describe('settingCaptions', () => {
    it('names the ends: more wanted on the right', () => {
        expect(settingCaptions('use_roads')).toEqual({ left: 'avoid', right: 'prefer', literal: false });
        expect(settingCaptions('avoid_bad_surfaces')).toEqual({ left: 'tolerate', right: 'avoid', literal: false });
        expect(settingCaptions('max_hiking_difficulty')).toEqual({ left: 'T1', right: 'T6', literal: true });
    });
});

describe('buildSettingRow', () => {
    it('is changed when the value is not the one the setting starts with', () => {
        expect(buildSettingRow('use_hills', 0.5, 0.5).changed).toBe(false);
        expect(buildSettingRow('use_hills', -4, 0.5).changed).toBe(true);
        expect(buildSettingRow('exclude_unpaved', true, false).changed).toBe(true);
        expect(buildSettingRow('exclude_unpaved', false, false).changed).toBe(false);
    });

    it('carries the slider, the chip and the tick of the default', () => {
        const row = buildSettingRow('driveway_factor', 5, 20);
        expect(row.valueText).toBe('×5');
        expect(row.defaultPosition).toBe(0);
        expect(row.slider.value).toBe(toSliderValue('driveway_factor', 5));
        expect(row.kind).toBe('slider');
        expect(buildSettingRow('exclude_unpaved', false, false).kind).toBe('switch');
    });
});
