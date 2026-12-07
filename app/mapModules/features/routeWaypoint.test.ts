import { describe, expect, it, vi } from 'vitest';
import { computeDistanceBetween } from '~/utils/geo';
import { computeInsertionIndex, hitTestRoute, insertionIndexAt, waypointPolylineIndices } from './routeWaypoint';

vi.mock('~/helpers/formatter', () => ({ formatDistance: String }));
vi.mock('~/helpers/locale', () => ({ lc: String }));
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: vi.fn() }));
vi.mock('~/mapModules/mapFeatures', () => ({ registerMapFeature: vi.fn() }));

const TEN_METERS = 0.00009;
const pos = (lat: number, lon: number) => ({ lat, lon });
/** a road going north from (45, 5): a vertex every 10 m */
function northRoad(vertexCount: number) {
    return Array.from({ length: vertexCount }, (unused, index) => pos(45 + index * TEN_METERS, 5));
}

// straight road of 101 vertices (1 km); waypoints at vertex 0, 25, 50, 75, 100
const road = northRoad(101);
const waypoints = [0, 25, 50, 75, 100].map((index) => road[index]);
const METERS_EAST = 1 / (111195 * Math.cos((45 * Math.PI) / 180));
const eastOf = (position: { lat: number; lon: number }, meters: number) => pos(position.lat, position.lon + meters * METERS_EAST);
const nearRoad = (vertex: number, offsetMeters: number) => eastOf(road[vertex], offsetMeters);

describe('insertionIndexAt', () => {
    const indices = [0, 25, 50, 75, 100];
    it('takes the leg the segment belongs to', () => {
        expect(insertionIndexAt(indices, 30)).toBe(2);
        expect(insertionIndexAt(indices, 60)).toBe(3);
        expect(insertionIndexAt(indices, 80)).toBe(4);
    });
    it('puts a segment starting at a waypoint after it', () => {
        expect(insertionIndexAt(indices, 25)).toBe(2);
        expect(insertionIndexAt(indices, 50)).toBe(3);
    });
    it('is never 0 nor past the last leg', () => {
        expect(insertionIndexAt(indices, 0)).toBe(1);
        expect(insertionIndexAt(indices, 100)).toBe(4);
        expect(insertionIndexAt(indices, 500)).toBe(4);
    });
});

describe('waypointPolylineIndices', () => {
    it('pins the ends and snaps the middle ones', () => {
        expect(waypointPolylineIndices(waypoints, road)).toEqual([0, 25, 50, 75, 100]);
    });
    it('snaps a waypoint 30 m off the route to its closest vertex', () => {
        const shifted = [waypoints[0], nearRoad(25, 30), waypoints[4]];
        expect(waypointPolylineIndices(shifted, road)).toEqual([0, 25, 100]);
    });
    it('gives a repeated waypoint two increasing indices', () => {
        // out and back: 0 -> 50 -> 0 -> 50 along the same road
        const route = [...road.slice(0, 51), ...road.slice(0, 50).reverse(), ...road.slice(1, 51)];
        const indices = waypointPolylineIndices([road[0], road[50], road[0], road[50]], route);
        expect(indices).toEqual([0, 50, 100, route.length - 1]);
    });
    it('stays nondecreasing on a winding route', () => {
        const winding = Array.from({ length: 200 }, (unused, index) => pos(45 + index * TEN_METERS * 0.5, 5 + Math.sin(index / 7) * 0.0005));
        const picked = [0, 30, 60, 90, 120, 199].map((index) => winding[index]);
        const indices = waypointPolylineIndices(picked, winding);
        expect(indices[0]).toBe(0);
        expect(indices[indices.length - 1]).toBe(199);
        for (let index = 1; index < indices.length; index++) {
            expect(indices[index]).toBeGreaterThanOrEqual(indices[index - 1]);
        }
    });
});

describe('computeInsertionIndex with a route', () => {
    it('inserts a point of the second leg after waypoint 1', () => {
        const result = computeInsertionIndex(road[40], waypoints, road);
        expect(result).toMatchObject({ index: 2, kind: 'insert', prev: 1, next: 2, basis: 'route', polylineIndex: 40 });
    });
    it('inserts a point of the first leg at index 1', () => {
        expect(computeInsertionIndex(road[10], waypoints, road)).toMatchObject({ index: 1, prev: 0, next: 1 });
    });
    it('inserts a point of the last leg at n - 1', () => {
        expect(computeInsertionIndex(road[90], waypoints, road).index).toBe(4);
    });
    it('uses the nearest leg for a point 40 m off the road', () => {
        const result = computeInsertionIndex(nearRoad(60, 40), waypoints, road);
        expect(result.index).toBe(3);
        expect(result.distanceFromRoute).toBeGreaterThan(35);
        expect(result.distanceFromRoute).toBeLessThan(45);
    });
    it('goes by the road geometry, not the straight line, on a U shaped leg', () => {
        // the road goes up the left arm from A, across, then down the right arm to B, then C. A point on the left arm
        // is 50 m from A, nearer to A than any leg chord would suggest: the straight-line rule would prepend it
        const left = Array.from({ length: 11 }, (unused, index) => pos(45 + index * TEN_METERS, 5));
        const across = Array.from({ length: 10 }, (unused, index) => pos(45 + 10 * TEN_METERS, 5 + (index + 1) * 0.0001));
        const right = Array.from({ length: 10 }, (unused, index) => pos(45 + (9 - index) * TEN_METERS, 5 + 0.001));
        const uRoute = [...left, ...across, ...right];
        const pointA = uRoute[0];
        const pointB = uRoute[uRoute.length - 1];
        const pointC = pos(45, 5.01);
        const uWaypoints = [pointA, pointB, pointC];
        const onLeftArm = pos(45 + 5 * TEN_METERS, 5);
        const result = computeInsertionIndex(onLeftArm, uWaypoints, [...uRoute, pointC], { waypointIndices: [0, uRoute.length - 1, uRoute.length] });
        expect(result).toMatchObject({ index: 1, prev: 0, next: 1, basis: 'route' });
    });
    it('prepends a point behind the start of an open route', () => {
        const behind = pos(45 - 5 * TEN_METERS, 5);
        expect(computeInsertionIndex(behind, waypoints, road)).toMatchObject({ index: 0, kind: 'prepend', prev: null, next: 0 });
    });
    it('appends a point beyond the end of an open route', () => {
        const beyond = pos(road[100].lat + 5 * TEN_METERS, 5);
        expect(computeInsertionIndex(beyond, waypoints, road)).toMatchObject({ index: 5, kind: 'append', prev: 4, next: null });
    });
    it('never prepends nor appends on a loop', () => {
        // a square of 20 vertices a side, walked A -> B -> C -> D -> A: first and last waypoint are the same place
        const side = 20;
        const square = [
            ...Array.from({ length: side }, (unused, index) => pos(45 + index * TEN_METERS, 5)),
            ...Array.from({ length: side }, (unused, index) => pos(45 + side * TEN_METERS, 5 + index * 0.00013)),
            ...Array.from({ length: side }, (unused, index) => pos(45 + (side - index) * TEN_METERS, 5 + side * 0.00013)),
            ...Array.from({ length: side + 1 }, (unused, index) => pos(45, 5 + (side - index) * 0.00013))
        ];
        const squareWaypoints = [square[0], square[2 * side], square[4 * side]];
        const behindStart = computeInsertionIndex(pos(45 - 2 * TEN_METERS, 5), squareWaypoints, square);
        expect(behindStart.kind).toBe('insert');
        const beforeEnd = computeInsertionIndex(square[4 * side - 5], squareWaypoints, square);
        expect(beforeEnd).toMatchObject({ index: 2, prev: 1, next: 2 });
        const afterStart = computeInsertionIndex(square[5], squareWaypoints, square);
        expect(afterStart).toMatchObject({ index: 1, prev: 0, next: 1 });
    });
    it('takes the pass of an out and back with the smaller straight detour', () => {
        // the same road walked up then down: both passes are on the point, only the waypoints tell them apart
        const outBack = [...road.slice(0, 51), ...road.slice(0, 50).reverse()];
        const outBackWaypoints = [outBack[0], outBack[22], outBack[50], outBack[100]];
        const point = nearRoad(10, 20);
        const options = { waypointIndices: [0, 22, 50, 100] };
        const result = computeInsertionIndex(point, outBackWaypoints, outBack, options);
        expect(result.index).toBe(3);
        expect(computeInsertionIndex(point, outBackWaypoints, outBack, options)).toEqual(result);
    });
    it('puts a point on a waypoint vertex after that waypoint', () => {
        expect(computeInsertionIndex(road[50], waypoints, road).index).toBe(3);
    });
    it('puts a mid-way point of two waypoints at index 1', () => {
        expect(computeInsertionIndex(road[50], [road[0], road[100]], road).index).toBe(1);
    });
    it('joins the nearest leg for a point 5 km away', () => {
        const far = pos(45 + 50 * TEN_METERS, 5.0636);
        const result = computeInsertionIndex(far, waypoints, road);
        expect(result.basis).toBe('route');
        expect(result.index).toBe(3);
        expect(result.distanceFromRoute).toBeGreaterThan(4500);
        expect(result.distanceFromRoute).toBeLessThan(5500);
    });
    it('only compares passes within the ambiguity', () => {
        // out along the road, back along a parallel one 25 m east. The point is 11 m from the out pass and 14 m from the return one
        const back = road
            .slice(0, 50)
            .map((position) => eastOf(position, 25))
            .reverse();
        const hairpin = [...road.slice(0, 51), ...back];
        const hairpinWaypoints = [hairpin[0], hairpin[6], hairpin[hairpin.length - 1]];
        const point = nearRoad(3, 11);
        const options = { waypointIndices: [0, 6, hairpin.length - 1] };
        expect(computeInsertionIndex(point, hairpinWaypoints, hairpin, { ...options, ambiguity: 0 }).index).toBe(1);
        expect(computeInsertionIndex(point, hairpinWaypoints, hairpin, { ...options, ambiguity: 30 }).index).toBe(2);
    });
    it('reports the detour like the straight line sum', () => {
        const point = nearRoad(40, 40);
        const result = computeInsertionIndex(point, waypoints, road);
        const expected = computeDistanceBetween(waypoints[1], point) + computeDistanceBetween(point, waypoints[2]) - computeDistanceBetween(waypoints[1], waypoints[2]);
        expect(result.detour).toBeCloseTo(expected, 0);
    });
    it('reports the distance to the first waypoint as the prepend detour', () => {
        const behind = pos(45 - 5 * TEN_METERS, 5);
        expect(computeInsertionIndex(behind, waypoints, road).detour).toBeCloseTo(computeDistanceBetween(behind, waypoints[0]), 0);
    });
    it('does not crash on duplicated consecutive waypoints', () => {
        const duplicated = [road[0], road[50], road[50], road[100]];
        const result = computeInsertionIndex(road[70], duplicated, road);
        expect(result.index).toBe(3);
    });
});

describe('computeInsertionIndex without a route', () => {
    it('appends with one or no waypoint', () => {
        expect(computeInsertionIndex(road[5], [road[0]])).toMatchObject({ index: 1, kind: 'append', basis: 'straight', polylineIndex: null, distanceFromRoute: Infinity });
        expect(computeInsertionIndex(road[5], [])).toMatchObject({ index: 0, kind: 'append', basis: 'straight' });
    });
    it('inserts a point between two waypoints of the cheapest leg', () => {
        expect(computeInsertionIndex(road[40], waypoints).index).toBe(2);
        expect(computeInsertionIndex(road[40], waypoints, [])).toMatchObject({ index: 2, basis: 'straight' });
        expect(computeInsertionIndex(road[40], waypoints, [road[0]]).index).toBe(2);
    });
    it('appends a point past the last waypoint', () => {
        expect(computeInsertionIndex(pos(road[100].lat + 20 * TEN_METERS, 5), waypoints).index).toBe(5);
    });
    it('appends on a tie', () => {
        expect(computeInsertionIndex(waypoints[4], waypoints).index).toBe(5);
    });
});

describe('hitTestRoute', () => {
    it('finds the segment, ratio and position of a touch near the line', () => {
        const hit = hitTestRoute(road, eastOf(pos((road[40].lat + road[41].lat) / 2, 5), 5), 10);
        expect(hit?.segment).toBe(40);
        expect(hit?.ratio).toBeCloseTo(0.5, 3);
        expect(hit?.distance).toBeGreaterThan(3);
        expect(hit?.distance).toBeLessThan(7);
        expect(hit?.position.lon).toBeCloseTo(5, 6);
    });
    it('returns null beyond the tolerance', () => {
        expect(hitTestRoute(road, nearRoad(40, 50), 10)).toBeNull();
    });
    it('returns the nearest of two passes', () => {
        const route = [pos(45, 5), pos(45.001, 5), pos(45.001, 5.0003), pos(45, 5.0003)];
        const hit = hitTestRoute(route, pos(45.0005, 5.00018), 20);
        expect(hit?.segment).toBe(2);
    });
});
