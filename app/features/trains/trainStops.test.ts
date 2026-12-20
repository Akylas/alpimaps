import { describe, expect, it } from 'vitest';

import type { TimedStop, TrainPosition } from '~/features/trains/livePosition';
import { stopRowsOf } from '~/features/trains/trainStops';

const stops: TimedStop[] = ['A', 'B', 'C', 'D'].map((name, index) => ({ name, lat: 0, lon: index, arrivalMillis: index * 10, departureMillis: index * 10 + 1 }));
const position = (overrides: Partial<TrainPosition>): TrainPosition => ({ lat: 0, lon: 0, bearing: 90, phase: 'moving', stopIndex: 0, progress: 0, ...overrides });

describe('stopRowsOf', () => {
    it('has every stop upcoming before the train left', () => {
        const { rows, movingAfter } = stopRowsOf(stops, position({ phase: 'beforeDeparture' }), { boardingIndex: 0, destinationIndex: 3 });
        expect(rows.map((row) => row.state)).toEqual(['upcoming', 'upcoming', 'upcoming', 'upcoming']);
        expect(movingAfter).toBeUndefined();
        expect(rows[0]).toMatchObject({ boarding: true, destination: false });
        expect(rows[3]).toMatchObject({ boarding: false, destination: true });
    });

    it('dims the stops passed and tells where the train is between two stops', () => {
        const { rows, movingAfter } = stopRowsOf(stops, position({ stopIndex: 1 }), { boardingIndex: 0, destinationIndex: 3 });
        expect(rows.map((row) => row.state)).toEqual(['passed', 'passed', 'upcoming', 'upcoming']);
        expect(movingAfter).toBe(1);
    });

    it('marks the stop the train is stopped at', () => {
        const { rows, movingAfter } = stopRowsOf(stops, position({ phase: 'atStop', stopIndex: 2 }), { boardingIndex: 0, destinationIndex: 3 });
        expect(rows.map((row) => row.state)).toEqual(['passed', 'passed', 'here', 'upcoming']);
        expect(movingAfter).toBeUndefined();
    });

    it('has every stop passed once arrived, and keeps the tracks it was given', () => {
        const { rows } = stopRowsOf(stops, position({ phase: 'arrived', stopIndex: 3 }), { boardingIndex: 0, destinationIndex: 3, tracks: { 0: 'B', 3: '3' } });
        expect(rows.map((row) => row.state)).toEqual(['passed', 'passed', 'passed', 'passed']);
        expect(rows.map((row) => row.track)).toEqual(['B', undefined, undefined, '3']);
    });

    it('is calm without a position', () => {
        expect(stopRowsOf(stops, undefined, { boardingIndex: 0, destinationIndex: 3 }).rows.every((row) => row.state === 'upcoming')).toBe(true);
    });
});
