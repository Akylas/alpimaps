import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getString: (_key: string, fallback: string) => fallback, setString: vi.fn(), remove: vi.fn() },
    Color: class {}
}));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));

const { valhallaSettingIsOn, valhallaSettingLevel, valhallaSettingToggled } = await import('./routing');

describe('valhallaSettingIsOn and valhallaSettingToggled', () => {
    const bicycle = (values: Record<string, unknown>) => ({ bicycle: values });

    it('is on above the off end of the range: the minimum, the maximum for a factor or a penalty', () => {
        expect(valhallaSettingIsOn('use_roads', 'bicycle', bicycle({ use_roads: 0 }))).toBe(false);
        expect(valhallaSettingIsOn('use_roads', 'bicycle', bicycle({ use_roads: 0.4 }))).toBe(true);
        expect(valhallaSettingIsOn('use_hills', 'pedestrian', { pedestrian: { use_hills: -20 } })).toBe(false);
        expect(valhallaSettingIsOn('use_hills', 'pedestrian', { pedestrian: { use_hills: 0.5 } })).toBe(true);
        expect(valhallaSettingIsOn('step_penalty', 'pedestrian', { pedestrian: { step_penalty: 20 } })).toBe(false);
        expect(valhallaSettingIsOn('step_penalty', 'pedestrian', { pedestrian: { step_penalty: 10 } })).toBe(true);
    });

    it('a tap turns an on setting off and an off one on, at the ends of its range', () => {
        expect(valhallaSettingToggled('use_roads', 'bicycle', bicycle({ use_roads: 0.4 }))).toBe(0);
        expect(valhallaSettingToggled('use_roads', 'bicycle', bicycle({ use_roads: 0 }))).toBe(1);
        expect(valhallaSettingToggled('use_hills', 'pedestrian', { pedestrian: { use_hills: 0.5 } })).toBe(-20);
        expect(valhallaSettingToggled('use_hills', 'pedestrian', { pedestrian: { use_hills: -20 } })).toBe(1);
        expect(valhallaSettingToggled('step_penalty', 'pedestrian', { pedestrian: { step_penalty: 10 } })).toBe(20);
        expect(valhallaSettingToggled('step_penalty', 'pedestrian', { pedestrian: { step_penalty: 20 } })).toBe(0);
    });

    it('two taps come back to where it was: on stays on, off stays off', () => {
        for (const start of [0, 0.3, 1]) {
            const once = valhallaSettingToggled('use_roads', 'bicycle', bicycle({ use_roads: start }));
            expect(valhallaSettingIsOn('use_roads', 'bicycle', bicycle({ use_roads: once }))).toBe(start === 0);
            const twice = valhallaSettingToggled('use_roads', 'bicycle', bicycle({ use_roads: once }));
            expect(valhallaSettingIsOn('use_roads', 'bicycle', bicycle({ use_roads: twice }))).toBe(start !== 0);
        }
    });

    it('flips a switch', () => {
        expect(valhallaSettingToggled('exclude_unpaved', 'bicycle', bicycle({ exclude_unpaved: false }))).toBe(true);
        expect(valhallaSettingToggled('exclude_unpaved', 'bicycle', bicycle({ exclude_unpaved: true }))).toBe(false);
    });
});

describe('valhallaSettingLevel', () => {
    it('is the share of the range a plain 0 to 1 setting is at', () => {
        expect(valhallaSettingLevel('use_roads', 'bicycle', { bicycle: { use_roads: 0.25 } })).toBe(0.25);
        expect(valhallaSettingLevel('use_roads', 'bicycle', { bicycle: { use_roads: 1 } })).toBe(1);
        expect(valhallaSettingLevel('use_roads', 'bicycle', { bicycle: { use_roads: 0 } })).toBe(0);
    });

    it('reads the options of the profile, or the options given as is', () => {
        expect(valhallaSettingLevel('use_roads', 'bicycle', { use_roads: 0.5 })).toBe(0.5);
    });

    it('turns a factor or a penalty around: the lower, the more it is wanted', () => {
        expect(valhallaSettingLevel('driveway_factor', 'pedestrian', { pedestrian: { driveway_factor: 5 } })).toBe(0.75);
        expect(valhallaSettingLevel('driveway_factor', 'pedestrian', { pedestrian: { driveway_factor: 20 } })).toBe(0);
        expect(valhallaSettingLevel('non_network_penalty', 'bicycle', { bicycle: { non_network_penalty: 0 } })).toBe(1);
    });

    it('is full or empty for a switch', () => {
        expect(valhallaSettingLevel('exclude_unpaved', 'bicycle', { bicycle: { exclude_unpaved: true } })).toBe(1);
        expect(valhallaSettingLevel('exclude_unpaved', 'bicycle', { bicycle: {} })).toBe(0);
    });

    it('is the position in the setting own range, not in 0 to 1', () => {
        // use_hills goes from -20 to 1, step_penalty and the factors from 0 to 20, the hiking difficulty from 1 to 6
        expect(valhallaSettingLevel('use_hills', 'pedestrian', { pedestrian: { use_hills: -20 } })).toBe(0);
        expect(valhallaSettingLevel('use_hills', 'pedestrian', { pedestrian: { use_hills: 1 } })).toBe(1);
        expect(valhallaSettingLevel('use_hills', 'pedestrian', { pedestrian: { use_hills: -9.5 } })).toBe(0.5);
        expect(valhallaSettingLevel('step_penalty', 'pedestrian', { pedestrian: { step_penalty: 10 } })).toBe(0.5);
        expect(valhallaSettingLevel('max_hiking_difficulty', 'pedestrian', { pedestrian: { max_hiking_difficulty: 3.5 } })).toBe(0.5);
    });

    it('stays between 0 and 1', () => {
        expect(valhallaSettingLevel('use_hills', 'pedestrian', { pedestrian: { use_hills: 5 } })).toBeLessThanOrEqual(1);
        expect(valhallaSettingLevel('use_hills', 'pedestrian', { pedestrian: { use_hills: -5 } })).toBeGreaterThanOrEqual(0);
    });
});
