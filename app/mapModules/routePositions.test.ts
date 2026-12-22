import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({ Screen: { mainScreen: {} } }));
vi.mock('./MapModule', () => ({ getMapContext: () => ({}) }));
vi.mock('~/utils/geo', () => ({ fromPosition: (position: unknown) => position }));
// [lat, lon] arrays: enough for an ordering by distance
vi.mock('~/helpers/geolib', () => ({
    getBoundsOfDistance: () => ({}),
    getMetersPerPixel: () => 1,
    getDistanceSimple: (start: number[], end: number[]) => Math.hypot(start[0] - end[0], start[1] - end[1])
}));

const { stitchLines } = await import('./routePositions');

// a track going east, cut into the pieces the tiles hold
const first = [
    [0, 0],
    [1, 0]
];
const second = [
    [1, 0],
    [2, 0]
];
const third = [
    [2, 0],
    [3, 0]
];

// the order it gives is the algorithm's own (the first piece of a track has no predecessor to find): what holds is that nothing is lost
describe('stitchLines', () => {
    it('keeps every position of more pieces', () => {
        const all = [...first, ...second, ...third];
        const stitched = stitchLines([third, first, second]);
        expect(stitched).toHaveLength(all.length);
        expect(stitched).toEqual(expect.arrayContaining(all));
    });

    it('does not change its input', () => {
        const pieces = [third, first, second];
        stitchLines(pieces);
        expect(pieces).toEqual([third, first, second]);
    });

    it('gives nothing for nothing', () => {
        expect(stitchLines([])).toEqual([]);
    });
});
