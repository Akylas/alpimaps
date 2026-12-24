import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('DEV_LOG', false));
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getString: (_key: string, fallback: string) => fallback, setString: vi.fn(), remove: vi.fn() },
    Color: class {}
}));
vi.mock('~/helpers/geolib', () => ({ getDistance: () => 0 }));
vi.mock('~/helpers/locale', () => ({ lc: (key: string) => `lc:${key}` }));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));

const { changedSettings, effectiveOptions, optionChips, profileChoices, profileLabel, profileSettingValues } = await import('./profileOptions');

const walker = { pedestrian: 'normal', bicycle: 'normal' } as const;

describe('profileLabel', () => {
    it('names a profile, a bicycle when unknown', () => {
        expect(profileLabel('auto')).toBe('lc:car');
        expect(profileLabel('pedestrian')).toBe('lc:walk');
        expect(profileLabel('motorcycle')).toBe('lc:motorcycle');
        expect(profileLabel('bicycle')).toBe('lc:bicycle');
        expect(profileLabel('whatever')).toBe('lc:bicycle');
    });
});

describe('profileSettingValues', () => {
    it('starts from what the profile starts with, then from what a route starts with', () => {
        // pedestrian starts with a driveway factor of 20, hills depend on the activity
        expect(profileSettingValues('pedestrian', {}, 'driveway_factor', walker)).toEqual({ value: 20, defaultValue: 20 });
        expect(profileSettingValues('pedestrian', {}, 'use_hills', { ...walker, pedestrian: 'mountainairing' })).toEqual({ value: 1, defaultValue: 1 });
    });
    it('tells what the user set apart from where it starts', () => {
        expect(profileSettingValues('pedestrian', { driveway_factor: 3 }, 'driveway_factor', walker)).toEqual({ value: 3, defaultValue: 20 });
    });
});

describe('effectiveOptions', () => {
    it('keeps what was changed and gives the start value to what was not', () => {
        expect(effectiveOptions('pedestrian', { use_hills: 0.9 }, 'use_hills', walker)).toEqual({ use_hills: 0.9 });
        expect(effectiveOptions('pedestrian', {}, 'use_hills', walker)).toEqual({ use_hills: 0.5 });
        expect(effectiveOptions('pedestrian', {}, 'use_hills', { ...walker, pedestrian: 'mountainairing' })).toEqual({ use_hills: 1 });
    });
});

describe('changedSettings', () => {
    it('is empty for a profile left as it starts', () => {
        expect(changedSettings('pedestrian', {}, walker)).toEqual([]);
        // saved at the value it starts with is not a change
        expect(changedSettings('pedestrian', { driveway_factor: 20 }, walker)).toEqual([]);
    });
    it('lists the settings that are not what the profile starts with', () => {
        expect(changedSettings('pedestrian', { driveway_factor: 3, use_tracks: 0, nothing_known: 1 }, walker)).toEqual(['driveway_factor', 'use_tracks']);
    });
    it('follows the activity, which changes what a setting starts with', () => {
        const options = { use_hills: 1 };
        expect(changedSettings('pedestrian', options, walker)).toEqual(['use_hills']);
        expect(changedSettings('pedestrian', options, { ...walker, pedestrian: 'mountainairing' })).toEqual([]);
    });
});

describe('optionChips', () => {
    it('has the chips of the profile, with their label', () => {
        expect(optionChips('auto', {}, walker).map((chip) => [chip.key, chip.label])).toEqual([
            ['use_highways', 'lc:highways'],
            ['use_tolls', 'lc:tolls']
        ]);
        expect(optionChips('pedestrian', {}, walker).map((chip) => chip.key)).toEqual(['driveway_factor', 'use_hills', 'weight', 'step_penalty']);
        expect(optionChips('car' as any, {}, walker)).toEqual([]);
    });
    it('turns a chip on when the setting is up at all in its range', () => {
        const [highways, tolls] = optionChips('auto', { use_highways: 0 }, walker);
        expect(highways.on).toBe(false);
        expect(highways.level).toBe(0);
        // never changed: it is at what a route starts with
        expect(tolls.on).toBe(true);
    });
});

describe('profileChoices', () => {
    const base = { pedestrian: 'normal', bicycle: 'normal' } as const;

    it('is the profiles, each with its glyph and its name', () => {
        const choices = profileChoices(base);
        expect(choices.map((choice) => choice.value)).toEqual(['auto', 'motorcycle', 'pedestrian', 'bicycle']);
        expect(choices.find((choice) => choice.value === 'bicycle')).toMatchObject({ icon: 'ph-bicycle', title: 'lc:bicycle' });
    });

    it('shows the type of activity picked for a profile instead of the profile, so the choice is read at a glance', () => {
        const choices = profileChoices({ pedestrian: 'trail', bicycle: 'gravel' });
        expect(choices.find((choice) => choice.value === 'pedestrian')).toMatchObject({ icon: 'ph-tree-evergreen', title: 'lc:ps_activity_trail' });
        expect(choices.find((choice) => choice.value === 'bicycle')).toMatchObject({ icon: 'ph-path', title: 'lc:ps_activity_gravel' });
        // the others have no type
        expect(choices.find((choice) => choice.value === 'auto')).toMatchObject({ icon: 'ph-car', title: 'lc:car' });
    });
});
