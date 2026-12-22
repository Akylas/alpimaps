import { describe, expect, it } from 'vitest';

import { estimatePosition, pathBetweenStops, splitPathAt, stopsOfLeg } from '~/features/trains/livePosition';
import type { TransitousLeg, TransitousPlace } from '~/features/trains/TransitousService';

const MINUTE = 60 * 1000;
const START = Date.UTC(2026, 11, 20, 12, 0);
const at = (minutes: number) => START + minutes * MINUTE;

// a straight line along the equator: one degree of longitude per 10 minutes, three stops
const path: [number, number][] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0]
];
const stops = [
    { lat: 0, lon: 0, arrivalMillis: at(0), departureMillis: at(0) },
    { lat: 0, lon: 1, arrivalMillis: at(10), departureMillis: at(12) },
    { lat: 0, lon: 3, arrivalMillis: at(32), departureMillis: at(32) }
];

describe('estimatePosition', () => {
    it('waits at the first stop before the departure', () => {
        expect(estimatePosition(stops, path, at(-5))).toMatchObject({ lon: 0, phase: 'beforeDeparture', stopIndex: 0 });
    });

    it('is on the way, in proportion to the time between two stops', () => {
        const position = estimatePosition(stops, path, at(5));
        expect(position.phase).toBe('moving');
        expect(position.lon).toBeCloseTo(0.5, 2);
        expect(position.lat).toBeCloseTo(0, 5);
        // heading east
        expect(position.bearing).toBeCloseTo(90, 0);
    });

    it('stays at a stop while the train is stopped there', () => {
        expect(estimatePosition(stops, path, at(11))).toMatchObject({ lon: 1, phase: 'atStop', stopIndex: 1 });
    });

    it('follows the path, not the straight line between the stops', () => {
        // from the stop at lon 1 to lon 3 the path goes by lon 2: halfway in time is halfway on the path
        const position = estimatePosition(stops, path, at(22));
        expect(position.lon).toBeCloseTo(2, 2);
        expect(position.stopIndex).toBe(1);
    });

    it('stays at the last stop once there', () => {
        expect(estimatePosition(stops, path, at(60))).toMatchObject({ lon: 3, phase: 'arrived', stopIndex: 2 });
    });

    it('tells how far along the trip the train is, by time', () => {
        expect(estimatePosition(stops, path, at(16)).progress).toBeCloseTo(0.5, 2);
    });

    it('has no position without a path or enough stops', () => {
        expect(estimatePosition(stops, [], at(5))).toBeUndefined();
        expect(estimatePosition(stops.slice(0, 1), path, at(5))).toBeUndefined();
    });
});

describe('stopsOfLeg', () => {
    const place = (name: string, lon: number, times: Partial<TransitousPlace>): TransitousPlace => ({ name, lat: 0, lon, ...times });
    const iso = (minutes: number) => new Date(at(minutes)).toISOString();
    const leg = {
        from: place('A', 0, { departure: iso(1), scheduledDeparture: iso(0) }),
        to: place('C', 3, { arrival: iso(33), scheduledArrival: iso(32) }),
        intermediateStops: [place('B', 1, { arrival: iso(11), departure: iso(13), scheduledArrival: iso(10), scheduledDeparture: iso(12) })]
    } as TransitousLeg;

    it('lists the ends and the stops between, with the times that include the delay', () => {
        expect(stopsOfLeg(leg)).toEqual([
            { lat: 0, lon: 0, arrivalMillis: at(1), departureMillis: at(1), name: 'A' },
            { lat: 0, lon: 1, arrivalMillis: at(11), departureMillis: at(13), name: 'B' },
            { lat: 0, lon: 3, arrivalMillis: at(33), departureMillis: at(33), name: 'C' }
        ]);
    });

    it('takes the scheduled time when the feed gives no other', () => {
        const planned = { ...leg, from: place('A', 0, { scheduledDeparture: iso(0) }), intermediateStops: [] } as TransitousLeg;
        expect(stopsOfLeg(planned)[0]).toMatchObject({ departureMillis: at(0) });
    });
});

describe('splitPathAt', () => {
    it('cuts the path where the train is: behind it and ahead of it share the point', () => {
        const { ahead, behind } = splitPathAt(path, { lat: 0, lon: 1.5 });
        expect(behind).toEqual([...path.slice(0, 2), [1.5, 0]]);
        expect(ahead).toEqual([[1.5, 0], ...path.slice(2)]);
    });

    it('has nothing behind at the start and nothing ahead at the end', () => {
        expect(splitPathAt(path, { lat: 0, lon: 0 }).behind).toEqual([[0, 0]]);
        expect(splitPathAt(path, { lat: 0, lon: 3 }).ahead).toEqual([[3, 0]]);
    });
});

describe('pathBetweenStops', () => {
    it('keeps the part of the path between two stops, the stops included', () => {
        expect(pathBetweenStops(stops, path, 1, 2)).toEqual(path.slice(1));
        expect(pathBetweenStops(stops, path, 0, 1)).toEqual(path.slice(0, 2));
    });

    it('keeps the whole path from the first stop to the last', () => {
        expect(pathBetweenStops(stops, path, 0, 2)).toEqual(path);
    });
});
