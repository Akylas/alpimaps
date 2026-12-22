import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 1 degree on the equator, in meters: the lines of the tests are that long
vi.mock('~/helpers/geolib', () => ({ getDistance: (start: number[], end: number[]) => Math.hypot(end[0] - start[0], end[1] - start[1]) * 111000 }));
vi.mock('~/helpers/formatter', () => ({ formatDistance: (meters: number) => `${meters} m` }));

const { appendHistory, copyWayPoints, createWayPoint, wayPointLines, wayPointPositions, wayPointsFromPlaces } = await import('./wayPoints');

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
});
afterEach(() => {
    vi.useRealTimers();
});

describe('createWayPoint', () => {
    it('puts the point at the position, with what the place tells', () => {
        const point = createWayPoint({ lat: 45, lon: 6 }, { title: 'Col', isStop: true });
        expect(point.geometry).toEqual({ type: 'Point', coordinates: [6, 45] });
        expect(point.properties).toMatchObject({ id: '1000', showOnMap: false, isStop: true, title: 'Col', name: 'Col' });
    });
    it('names it from the title first, then the name', () => {
        expect(createWayPoint({ lat: 0, lon: 0 }, { title: 'A', name: 'B' }).properties.name).toBe('A');
        expect(createWayPoint({ lat: 0, lon: 0 }, { name: 'B' }).properties.name).toBe('B');
    });
});

describe('wayPointsFromPlaces', () => {
    it('flags the first as the start and the last as the end, each with its own id', () => {
        const points = wayPointsFromPlaces([
            { name: 'A', position: { lat: 1, lon: 2 } },
            { name: 'B', position: { lat: 3, lon: 4 } },
            { name: 'C', position: { lat: 5, lon: 6 } }
        ]);
        expect(points.map((point) => [point.properties.name, point.properties.isStart, point.properties.isStop])).toEqual([
            ['A', true, false],
            ['B', false, false],
            ['C', false, true]
        ]);
        expect(new Set(points.map((point) => point.properties.id)).size).toBe(3);
        expect(points[1].geometry).toEqual({ type: 'Point', coordinates: [4, 3] });
    });
    it('is both the start and the end with a single place', () => {
        const [point] = wayPointsFromPlaces([{ name: 'A', position: { lat: 1, lon: 2 } }]);
        expect(point.properties).toMatchObject({ isStart: true, isStop: true });
    });
});

describe('wayPointLines', () => {
    const point = (lon: number, lat: number) => ({ geometry: { type: 'Point' as const, coordinates: [lon, lat] } });
    it('has a line between each point and the next one, with its length', () => {
        const lines = wayPointLines([point(0, 0), point(1, 0), point(3, 0)]);
        expect(lines).toHaveLength(2);
        expect(lines[0].geometry).toEqual({
            type: 'LineString',
            coordinates: [
                [0, 0],
                [1, 0]
            ]
        });
        expect(lines[0].properties).toEqual({ id: '10001', class: 'waypointline', text: '111000 m' });
        expect(lines[1].properties.text).toBe('222000 m');
    });
    it('has no line for less than two points', () => {
        expect(wayPointLines([])).toEqual([]);
        expect(wayPointLines([point(0, 0)])).toEqual([]);
    });
});

describe('wayPointPositions', () => {
    it('turns the coordinates of the points back to positions', () => {
        expect(wayPointPositions([{ geometry: { type: 'Point', coordinates: [6, 45] } }])).toEqual([{ lat: 45, lon: 6 }]);
    });
});

describe('copyWayPoints', () => {
    it('copies the properties, which are what is edited in place', () => {
        const source = [{ properties: { isStart: true } }];
        const [copy] = copyWayPoints(source);
        copy.properties.isStart = false;
        expect(source[0].properties.isStart).toBe(true);
    });
});

describe('appendHistory', () => {
    it('adds a snapshot after the one shown', () => {
        expect(appendHistory(['a', 'b'], 1, 'c', 5)).toEqual(['a', 'b', 'c']);
    });
    it('drops what was undone', () => {
        expect(appendHistory(['a', 'b', 'c'], 0, 'd', 5)).toEqual(['a', 'd']);
    });
    it('forgets the oldest past the maximum', () => {
        expect(appendHistory(['a', 'b', 'c'], 2, 'd', 3)).toEqual(['b', 'c', 'd']);
    });
    it('starts the history from the first snapshot', () => {
        expect(appendHistory([], -1, 'a', 3)).toEqual(['a']);
    });
});
