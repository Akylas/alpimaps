import { describe, expect, it } from 'vitest';
import { createGainAccumulator } from './gain';

function totals(altitudes: number[], filterStep = 5) {
    const gain = createGainAccumulator(filterStep);
    let result = { ascent: 0, descent: 0 };
    for (const altitude of altitudes) {
        result = gain.add(altitude);
    }
    return result;
}

const ramp = (from: number, to: number, step = 1) => Array.from({ length: Math.round(Math.abs(to - from) / step) + 1 }, (unused, index) => from + Math.sign(to - from) * index * step);

describe('createGainAccumulator', () => {
    it('keeps what is left under the filter step at the top of a climb', () => {
        expect(totals(ramp(1000, 1010))).toEqual({ ascent: 10, descent: 0 });
    });

    it('keeps the tail of a descent as well', () => {
        expect(totals(ramp(1010, 1000))).toEqual({ ascent: 0, descent: 10 });
    });

    it('counts a climb and the descent back down in full', () => {
        expect(totals([...ramp(1100, 1110), ...ramp(1109, 1100)])).toEqual({ ascent: 10, descent: 10 });
    });

    it('does not count a dip under the filter step on the way back up', () => {
        expect(totals([1000, 1010, 1007, 1010])).toEqual({ ascent: 10, descent: 0 });
    });

    it('counts a dip over the filter step as descent, and the climb out of it', () => {
        expect(totals([1000, 1010, 1002, 1010])).toEqual({ ascent: 18, descent: 8 });
    });

    it('still ignores 1 m dither on flat ground', () => {
        const dither = Array.from({ length: 100 }, (unused, index) => (index % 2 === 0 ? 1000 : 1001));
        expect(totals(dither)).toEqual({ ascent: 0, descent: 0 });
    });

    it('does not count a move under the step when the line is flat', () => {
        expect(totals(ramp(1000, 1005))).toEqual({ ascent: 0, descent: 0 });
    });

    it('does not count the same half metre twice on a slow ramp', () => {
        expect(totals(ramp(1000, 1020, 0.5)).ascent).toBeCloseTo(20, 6);
    });

    it('returns the running totals, which the profile stores per point', () => {
        const gain = createGainAccumulator(5);
        const running = ramp(1000, 1010).map((altitude) => gain.add(altitude).ascent);
        expect(running[0]).toBe(0);
        expect(running[running.length - 1]).toBe(10);
        expect([...running].sort((first, second) => first - second)).toEqual(running);
    });
});
