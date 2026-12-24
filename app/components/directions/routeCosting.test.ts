import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubGlobal('DEV_LOG', false));
vi.mock('@nativescript/core', () => ({
    ApplicationSettings: { getString: (_key: string, fallback: string) => fallback, setString: vi.fn(), remove: vi.fn() },
    Color: class {}
}));
// 1 degree of longitude on the equator, in meters: a segment of the tests is that long
vi.mock('~/helpers/geolib', () => ({ getDistance: (start: number[], end: number[]) => Math.hypot(end[0] - start[0], end[1] - start[1]) * 111000 }));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));

const { alternativeRouteOptions, bicycleTypeName, buildCostingOptions, buildRouteItem, computeStepsOnePass, settingDefaultValue } = await import('./routeCosting');

const walker = { pedestrian: 'normal', bicycle: 'normal' } as const;

describe('bicycleTypeName', () => {
    it('names the type of bicycle the way Valhalla does, Hybrid when unknown', () => {
        expect(bicycleTypeName('enduro')).toBe('Mountain');
        expect(bicycleTypeName('mountain')).toBe('Mountain');
        expect(bicycleTypeName('gravel')).toBe('Cross');
        expect(bicycleTypeName('road')).toBe('Road');
        expect(bicycleTypeName('normal')).toBe('Hybrid');
    });
});

describe('settingDefaultValue', () => {
    it('follows the activity for what it changes', () => {
        expect(settingDefaultValue('pedestrian', 'use_hills', walker)).toBe(0.5);
        expect(settingDefaultValue('pedestrian', 'use_hills', { ...walker, pedestrian: 'mountainairing' })).toBe(1);
        expect(settingDefaultValue('bicycle', 'use_hills', { ...walker, bicycle: 'road' })).toBe(0.5);
        expect(settingDefaultValue('pedestrian', 'step_penalty', { ...walker, pedestrian: 'running' })).toBe(130);
        expect(settingDefaultValue('bicycle', 'avoid_bad_surfaces', { ...walker, bicycle: 'road' })).toBe(0.75);
        expect(settingDefaultValue('pedestrian', 'avoid_bad_surfaces', walker)).toBe(0.25);
        expect(settingDefaultValue('auto', 'alley_factor', walker)).toBe(1);
        expect(settingDefaultValue('pedestrian', 'alley_factor', walker)).toBe(2);
        expect(settingDefaultValue('bicycle', 'bicycle_type', { ...walker, bicycle: 'gravel' })).toBe('Cross');
    });
    it('has a trail type: hills as a hiker likes them, a runner\'s pace, the steps a trail has cost little', () => {
        const trail = { ...walker, pedestrian: 'trail' } as const;
        expect(settingDefaultValue('pedestrian', 'use_hills', trail)).toBeGreaterThan(settingDefaultValue('pedestrian', 'use_hills', walker) as number);
        expect(settingDefaultValue('pedestrian', 'step_penalty', trail)).toBeLessThan(settingDefaultValue('pedestrian', 'step_penalty', { ...walker, pedestrian: 'running' }) as number);
        expect(settingDefaultValue('pedestrian', 'walking_speed', trail)).toBeGreaterThan(settingDefaultValue('pedestrian', 'walking_speed', walker) as number);
    });
    it('slows the speed down with the weight carried', () => {
        const light = Number(settingDefaultValue('pedestrian', 'walking_speed', walker));
        expect(settingDefaultValue('pedestrian', 'walking_speed', walker, { weight: 0.5 })).toBeCloseTo(light * 0.8);
    });
    it('has nothing for a setting it does not know', () => {
        expect(settingDefaultValue('pedestrian', 'nope', walker)).toBeUndefined();
    });
});

describe('buildCostingOptions', () => {
    it('lets the compute override the saved profile, which overrides what is shared', () => {
        const costing = buildCostingOptions('pedestrian', walker, { use_ferry: 0, shortest: false }, { shortest: true, use_hills: 0.9 }, { use_hills: 0.1 });
        expect(costing.pedestrian.shortest).toBe(true);
        expect(costing.pedestrian.use_hills).toBe(0.1);
    });
    it('fills every setting of the profile and of the common ones that was not given', () => {
        const costing = buildCostingOptions('pedestrian', walker, {}, { use_tracks: 0.1 }, undefined);
        expect(costing.pedestrian.use_tracks).toBe(0.1);
        expect(costing.pedestrian.service_penalty).toBe(15);
        expect(costing.pedestrian.max_hiking_difficulty).toBe(6);
        expect(costing.pedestrian.driveway_factor).toBe(5);
    });
    it('computes a default speed from the weight it was given, not from a missing one', () => {
        const costing = buildCostingOptions('pedestrian', walker, {}, { weight: 1 }, {});
        expect(costing.pedestrian.walking_speed).toBeCloseTo(Number(settingDefaultValue('pedestrian', 'walking_speed', walker)) * 0.6);
    });
    it('sets the type of bicycle, over what was saved', () => {
        const costing = buildCostingOptions('bicycle', { ...walker, bicycle: 'road' }, {}, { bicycle_type: 'Cross' }, {});
        expect(costing.bicycle.bicycle_type).toBe('Road');
    });
});

describe('alternativeRouteOptions', () => {
    it('starts with the profile as it is, and gives each variant a color', () => {
        for (const profile of ['pedestrian', 'bicycle', 'auto'] as const) {
            const [first, ...others] = alternativeRouteOptions(profile);
            expect(first).toEqual({});
            expect(others.every((option) => typeof option.style?.color === 'string')).toBe(true);
        }
    });
    it('has a different count per kind of profile', () => {
        expect(alternativeRouteOptions('pedestrian')).toHaveLength(4);
        expect(alternativeRouteOptions('bicycle')).toHaveLength(5);
        expect(alternativeRouteOptions('motorcycle')).toHaveLength(5);
    });
});

describe('computeStepsOnePass', () => {
    // three points on the equator, about 111 km apart each
    const coords = [
        [0, 0],
        [1, 0],
        [2, 0]
    ];
    it('puts a step each stepDist along the line, with the distance it is from each end', () => {
        const steps = computeStepsOnePass(coords, 100000, 222000);
        expect(steps).toHaveLength(2);
        expect(steps[0].distFromStart).toBe(100000);
        expect(steps[0].distFromStartStr).toBe('100');
        expect(steps[0].distToEnd).toBe(122000);
        expect(steps[0].geometry.coordinates[0]).toBeCloseTo(0.9, 1);
        expect(steps[1].distFromStart).toBe(200000);
        // a step falls on the second segment
        expect(steps[1].geometry.coordinates[0]).toBeGreaterThan(1);
    });
    it('gives the level of the biggest round number of kilometres', () => {
        const steps = computeStepsOnePass(coords, 50000, 222000);
        // 50 km, 100 km, 150 km, 200 km
        expect(steps.map((step) => step.level)).toEqual([2, 1, 2, 1]);
    });
    it('gives no step on a line shorter than a step', () => {
        expect(computeStepsOnePass(coords, 500000, 222000)).toEqual([]);
    });
});

describe('buildRouteItem', () => {
    const positions = [
        { lat: 45, lon: 6 },
        { lat: 45.1, lon: 6.1 }
    ];
    const route = { route: { totalDistance: 12, totalTime: 3, waypoints: [] }, instructions: [], profile: { dplus: 10, dmin: 5 } } as any;
    it('names the route and tells what it was computed with', () => {
        const item = buildRouteItem({ activity: { ...walker, bicycle: 'road' }, name: 'A - B', positions, profile: 'bicycle', route });
        expect(item.properties.name).toBe('A - B');
        expect(item.properties.class).toBe('bicycle');
        expect(item.properties.route.subtype).toBe('road');
        expect(item.properties.route.type).toBe('bicycle');
        expect(item.properties.profile).toEqual({ dplus: 10, dmin: 5 });
        expect(item.properties.zoomBounds.southwest).toEqual({ lat: 45, lon: 6 });
    });
    it('has no subtype for a motor profile and no style unless given one', () => {
        const item = buildRouteItem({ activity: walker, name: 'A - B', positions, profile: 'auto', route: { ...route, profile: undefined } });
        expect(item.properties.route.subtype).toBeUndefined();
        expect(item.properties.style).toBeUndefined();
        expect(item.properties.profile).toBeUndefined();
        const styled = buildRouteItem({ activity: walker, name: 'A - B', positions, profile: 'auto', route, style: { color: '#fff' } });
        expect(styled.properties.style).toEqual({ color: '#fff' });
    });
    it('parses its geometry once, when it is read', () => {
        const item = buildRouteItem({ activity: walker, name: 'A - B', positions, profile: 'pedestrian', route });
        expect(item._parsedGeometry).toBeUndefined();
        expect(item.geometry.coordinates).toEqual([
            [6, 45],
            [6.1, 45.1]
        ]);
        expect(item.geometry).toBe(item.geometry);
        expect(item.route).toBe(route.route);
    });
});
