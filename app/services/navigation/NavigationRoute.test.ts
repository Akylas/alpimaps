import { describe, expect, it, vi } from 'vitest';

// a webpack DefinePlugin global
vi.stubGlobal('DEV_LOG', false);
vi.mock('@nativescript/core', () => ({ ApplicationSettings: { getNumber: (key: string, fallback: number) => fallback, getBoolean: (key: string, fallback: boolean) => fallback } }));
vi.mock('~/helpers/formatter', () => ({ UNITS: {}, convertDurationSeconds: () => '', convertValueToUnit: () => [0, ''], formatDuration: () => '', formatValue: () => '' }));
vi.mock('~/helpers/geolib', () => ({
    getRhumbLineBearing: (from: { lat: number; lon: number }, to: { lat: number; lon: number }) => (Math.atan2(to.lon - from.lon, to.lat - from.lat) * 180) / Math.PI
}));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));
vi.mock('~/services/PackageService', () => ({ packageService: { getRouteItemPoses: (item: { positions: unknown }) => item.positions } }));

import { OffRouteDetector } from '~/utils/navigation';
import { NavigationRoute } from './NavigationRoute';

const METER_LAT = 1 / 111_195;
const METER_LON = METER_LAT / Math.cos((45 * Math.PI) / 180);
const at = (east: number, north: number) => ({ lat: 45 + north * METER_LAT, lon: 5 + east * METER_LON });
const SECOND_MS = 1000;
const START = 1_000_000;

// the route the user picked runs north along east 0; the road the detour follows runs west to it
// at north 460, and starts at east 200, which is 40 m south of where the user stands off road
const base = [at(0, 0), at(0, 500), at(0, 1000), at(0, 1500)];
const roadStart = at(200, 460);
const detourPositions = [roadStart, at(100, 460), at(0, 460)];
const OFF_ROAD_GAP = 40;
const userOffRoad = at(200, 500);

function followingDetour(startGap?: number) {
    const route = new NavigationRoute({ positions: base } as any);
    route.setDetour({ positions: detourPositions, instructions: [], rejoinIndex: 1, totalDistance: 240, totalTime: 200, startGap });
    return route;
}

// a standing user whose fix wanders by 5 m, as a phone does
const jitter = [
    [3, -4],
    [-5, 2],
    [4, 5],
    [-2, -5],
    [5, 1],
    [-4, -3],
    [1, 5],
    [-5, -1]
];
const jittered = (position: { lat: number; lon: number }, step: number) => {
    const [east, north] = jitter[step % jitter.length];
    return { lat: position.lat + north * METER_LAT, lon: position.lon + east * METER_LON, horizontalAccuracy: 8, speed: 0 };
};

describe('NavigationRoute.measure on a detour', () => {
    const offRouteFixes = (route: NavigationRoute, fixes: { lat: number; lon: number }[]) => {
        const detector = new OffRouteDetector(() => ({ distance: 25, fixes: 3 }));
        return fixes.map((fix, step) => route.measure(detector, fix, START + step * SECOND_MS).offRoute);
    };

    it('keeps a user standing where the road is 40 m away on the detour, whatever the fix does', () => {
        const route = followingDetour(OFF_ROAD_GAP);
        const fixes = Array.from({ length: 40 }, (unused, step) => jittered(userOffRoad, step));
        expect(offRouteFixes(route, fixes).filter(Boolean)).toEqual([]);
    });

    it('keeps them on it while they walk to the road', () => {
        const route = followingDetour(OFF_ROAD_GAP);
        const fixes = Array.from({ length: 12 }, (unused, step) => jittered(at(200, 500 - step * 3.5), step));
        expect(offRouteFixes(route, fixes).filter(Boolean)).toEqual([]);
    });

    it('without a gap to the road, 40 m from the detour is off it', () => {
        const route = followingDetour();
        const fixes = Array.from({ length: 8 }, (unused, step) => jittered(userOffRoad, step));
        expect(offRouteFixes(route, fixes).at(-1)).toBe(true);
    });

    it('lets go once they wander away from where the road starts', () => {
        const route = followingDetour(OFF_ROAD_GAP);
        const fixes = Array.from({ length: 8 }, (unused, step) => jittered(at(200, 600), step));
        expect(offRouteFixes(route, fixes).at(-1)).toBe(true);
    });

    it('holds them to the plain tolerance once they are on the road', () => {
        const route = followingDetour(OFF_ROAD_GAP);
        const onRoad = Array.from({ length: 4 }, (unused, step) => jittered(at(150, 460), step));
        // 40 m from the road, but nowhere near where it starts
        const aside = Array.from({ length: 8 }, (unused, step) => jittered(at(50, 500), step));
        expect(offRouteFixes(route, [...onRoad, ...aside]).at(-1)).toBe(true);
    });
});
