import { describe, expect, it } from 'vitest';

import type { TimedStop, TrainPosition } from '~/features/trains/livePosition';
import { trainStatusOf } from '~/features/trains/trainStatus';

const MINUTE = 60 * 1000;
const NOW = Date.UTC(2026, 11, 20, 12, 0);
const stops: TimedStop[] = [0, 30, 60].map((minutes, index) => ({ name: `S${index}`, lat: 0, lon: index, arrivalMillis: NOW + minutes * MINUTE, departureMillis: NOW + minutes * MINUTE }));
const scheduled = { departure: NOW, arrival: NOW + 60 * MINUTE };
const base = { stops, boardingIndex: 0, destinationIndex: 2, scheduled, now: NOW - 12 * MINUTE };
const moving = (stopIndex: number): TrainPosition => ({ lat: 0, lon: 0, bearing: 0, phase: 'moving', stopIndex, progress: 0.4 });

describe('trainStatusOf', () => {
    it('counts the minutes to the departure while the train waits', () => {
        const position: TrainPosition = { lat: 0, lon: 0, bearing: 0, phase: 'beforeDeparture', stopIndex: 0, progress: 0 };
        expect(trainStatusOf({ ...base, position })).toMatchObject({ kind: 'waiting', minutesToDeparture: 12, delayMinutes: 0 });
    });

    it('says how late it is on its way, and which stop is next', () => {
        const late = [{ ...stops[0], arrivalMillis: NOW + 7 * MINUTE, departureMillis: NOW + 7 * MINUTE }, { ...stops[1], arrivalMillis: NOW + 37 * MINUTE, departureMillis: NOW + 37 * MINUTE }, { ...stops[2], arrivalMillis: NOW + 67 * MINUTE, departureMillis: NOW + 67 * MINUTE }];
        expect(trainStatusOf({ ...base, stops: late, now: NOW + 20 * MINUTE, position: moving(0) })).toMatchObject({ kind: 'late', delayMinutes: 7, nextStopIndex: 1 });
    });

    it('is on time under two minutes', () => {
        expect(trainStatusOf({ ...base, now: NOW + 10 * MINUTE, position: moving(0) })).toMatchObject({ kind: 'onTime', nextStopIndex: 1 });
    });

    it('says arrived at the end, and cancelled before anything', () => {
        const arrived: TrainPosition = { lat: 0, lon: 0, bearing: 0, phase: 'arrived', stopIndex: 2, progress: 1 };
        expect(trainStatusOf({ ...base, now: NOW + 70 * MINUTE, position: arrived }).kind).toBe('arrived');
        expect(trainStatusOf({ ...base, position: arrived, cancelled: true }).kind).toBe('cancelled');
    });

    it('is on time without a position', () => {
        expect(trainStatusOf({ ...base, position: undefined })).toMatchObject({ kind: 'waiting' });
    });
});
