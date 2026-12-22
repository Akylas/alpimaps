import { describe, expect, it } from 'vitest';
import { daylightLeftSeconds, daylightSeconds, moonPhaseName, nightRanges } from './astronomy';

describe('moonPhaseName', () => {
    it('names the eight phases of suncalc, 0 being new and 0.5 full', () => {
        expect(moonPhaseName(0)).toEqual({ shape: 'new', waxing: null });
        expect(moonPhaseName(0.125)).toEqual({ shape: 'crescent', waxing: true });
        expect(moonPhaseName(0.25)).toEqual({ shape: 'quarter', waxing: true });
        expect(moonPhaseName(0.37)).toEqual({ shape: 'gibbous', waxing: true });
        expect(moonPhaseName(0.5)).toEqual({ shape: 'full', waxing: null });
        expect(moonPhaseName(0.62)).toEqual({ shape: 'gibbous', waxing: false });
        expect(moonPhaseName(0.75)).toEqual({ shape: 'quarter', waxing: false });
        expect(moonPhaseName(0.875)).toEqual({ shape: 'crescent', waxing: false });
    });

    it('wraps the last sliver back to the new moon', () => {
        expect(moonPhaseName(0.99)).toEqual({ shape: 'new', waxing: null });
    });
});

describe('nightRanges', () => {
    it('gives the stretches under the horizon, cut where the line crosses it', () => {
        const ranges = nightRanges([-10, -5, 5, 10, -5, -10]);
        expect(ranges).toHaveLength(2);
        expect(ranges[0][0]).toBe(0);
        expect(ranges[0][1]).toBeCloseTo(1.5);
        expect(ranges[1][0]).toBeCloseTo(3 + 2 / 3);
        expect(ranges[1][1]).toBe(5);
    });

    it('is empty under a sun that never sets and whole under one that never rises', () => {
        expect(nightRanges([10, 20, 10])).toEqual([]);
        expect(nightRanges([-10, -20, -10])).toEqual([[0, 2]]);
    });
});

describe('daylight', () => {
    const sunrise = Date.UTC(2026, 11, 14, 7, 52);
    const sunset = Date.UTC(2026, 11, 14, 16, 39);

    it('lasts from sunrise to sunset', () => {
        expect(daylightSeconds(sunrise, sunset)).toBe(8 * 3600 + 47 * 60);
    });

    it('has what is left of it after a time of the day, never more than the day or less than nothing', () => {
        expect(daylightLeftSeconds(Date.UTC(2026, 11, 14, 14, 32), sunrise, sunset)).toBe(2 * 3600 + 7 * 60);
        expect(daylightLeftSeconds(Date.UTC(2026, 11, 14, 3, 0), sunrise, sunset)).toBe(8 * 3600 + 47 * 60);
        expect(daylightLeftSeconds(Date.UTC(2026, 11, 14, 20, 0), sunrise, sunset)).toBe(0);
    });

    it('says nothing where the sun does not rise or set', () => {
        expect(daylightSeconds(NaN, NaN)).toBeNull();
        expect(daylightLeftSeconds(sunrise, NaN, NaN)).toBeNull();
    });
});
