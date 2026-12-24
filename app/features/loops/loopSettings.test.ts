import { describe, expect, it } from 'vitest';
import { HEADINGS, LOOP_LENGTH_RANGE, clampLength, defaultLength, nextHeading } from '~/features/loops/loopSettings';

describe('loop length', () => {
    it('is longer by default on a bike than on foot', () => {
        expect(defaultLength('bicycle')).toBeGreaterThan(defaultLength('pedestrian'));
    });

    it('stays inside what the profile can do', () => {
        expect(clampLength('pedestrian', 500)).toBe(LOOP_LENGTH_RANGE.pedestrian.max);
        expect(clampLength('bicycle', 0)).toBe(LOOP_LENGTH_RANGE.bicycle.min);
        expect(clampLength('bicycle', 42)).toBe(42);
    });

    it('is never above what the offline service accepts', () => {
        // service_limits.round_trip.max_distance of cairn's valhalla.json is 150 km
        expect(LOOP_LENGTH_RANGE.bicycle.max).toBeLessThanOrEqual(150);
    });
});

describe('nextHeading', () => {
    it('goes round the compass from any direction, and back to any', () => {
        const seen = [undefined];
        let heading = nextHeading(undefined);
        while (heading !== undefined) {
            seen.push(heading);
            heading = nextHeading(heading);
        }
        expect(seen).toEqual([undefined, ...HEADINGS]);
        expect(HEADINGS).toHaveLength(8);
    });

    it('starts again from any direction for a heading it does not know', () => {
        expect(nextHeading(17)).toBe(HEADINGS[0]);
    });
});
