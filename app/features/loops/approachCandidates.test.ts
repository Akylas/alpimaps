import { describe, expect, it } from 'vitest';
import { APPROACH_SHARE, approachAccepted, fromWebMercator, nearestTrailheads } from '~/features/loops/approachCandidates';

const origin = { lat: 45, lon: 5 };
// about 111 m per 0.001 degree of latitude
const north = (meters: number) => ({ lat: origin.lat + meters / 111195, lon: origin.lon });
const never = async () => false;

describe('nearestTrailheads', () => {
    it('lists the paths outside the town, the nearest first', async () => {
        const found = await nearestTrailheads({ origin, vertices: [north(900), north(300), north(1500)], isTown: never });
        expect(found.map((candidate) => Math.round(candidate.meters))).toEqual([300, 900, 1500]);
    });

    it('leaves the paths that are still in town, and goes on to the ones beyond', async () => {
        const inTown = async (position) => position.lat < north(1000).lat;
        const found = await nearestTrailheads({ origin, vertices: [north(300), north(900), north(1500)], isTown: inTown });
        expect(found.map((candidate) => Math.round(candidate.meters))).toEqual([1500]);
    });

    it('keeps candidates apart: the points of one path are one way out', async () => {
        const vertices = [north(500), north(550), north(600), north(900)];
        const found = await nearestTrailheads({ origin, vertices, isTown: never, separation: 250 });
        expect(found.map((candidate) => Math.round(candidate.meters))).toEqual([500, 900]);
    });

    it('stops at the radius and at the maximum', async () => {
        const vertices = [north(300), north(900), north(5000)];
        expect(await nearestTrailheads({ origin, vertices, isTown: never, radius: 4000 })).toHaveLength(2);
        expect(await nearestTrailheads({ origin, vertices, isTown: never, radius: 10000, max: 1 })).toHaveLength(1);
    });

    it('does not ask the map about a point that is next to one it already asked about', async () => {
        const asked: number[] = [];
        const isTown = async (position) => {
            asked.push(position.lat);
            return true;
        };
        await nearestTrailheads({ origin, vertices: [north(500), north(520), north(540), north(900)], isTown, separation: 250 });
        expect(asked).toHaveLength(2);
    });
});

describe('approachAccepted', () => {
    it('takes a way out and back that is a small part of the loop only', () => {
        expect(approachAccepted(1, 10)).toBe(true);
        expect(approachAccepted(2, 10)).toBe(true);
        expect(approachAccepted(2.1, 10)).toBe(false);
        expect(APPROACH_SHARE).toBe(0.4);
    });
});

describe('fromWebMercator', () => {
    // the forward formula, apart from the one tested
    const toWebMercator = ({ lat, lon }) => ({ x: (lon * Math.PI * 6378137) / 180, y: 6378137 * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) });

    it('gives back the position a tile geometry in meters was made from', () => {
        const position = { lat: 46.18018, lon: 5.57368 };
        const { x, y } = toWebMercator(position);
        const back = fromWebMercator(x, y);
        expect(back.lat).toBeCloseTo(position.lat, 6);
        expect(back.lon).toBeCloseTo(position.lon, 6);
    });
});
