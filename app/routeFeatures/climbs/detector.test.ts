import { describe, expect, it } from 'vitest';
import { COROS_DIP_RATIO, COROS_TURN_M, PROFILE_SMOOTH_M, PROFILE_TURN_M, type ClimbProfilePoint, detectAscents, detectClimbSpans } from './detector';
import { DEFAULT_CLIMB_OPTIONS, type ProfilePoint, findClimbs } from './steep';

const STEP = 10;

/** A profile of legs `[length m, grade %]`, one point every 10 m. */
function profile(...legs: [number, number][]): ProfilePoint[] {
    const data: ProfilePoint[] = [{ d: 0, a: 100, g: legs[0][1] }];
    for (const [length, grade] of legs) {
        for (let covered = STEP; covered <= length; covered += STEP) {
            const previous = data[data.length - 1];
            data.push({ d: previous.d + STEP, a: previous.a + (grade * STEP) / 100, g: grade });
        }
    }
    return data;
}

/** The golden profile of specs/route-hill-alerts.md section 10, distances in metres. */
const GOLDEN: ClimbProfilePoint[] = [180, 180, 170, 160, 150, 140, 130, 130, 140, 150, 160, 170, 180, 180, 186, 192, 198, 204, 210, 210].map((a, index) => ({
    d: (index * 100187) / 1000,
    a
}));

describe('COROS climb segmentation', () => {
    it('finds the golden descent and ascent of the spec with their plateau-trimmed indices', () => {
        const spans = detectClimbSpans(GOLDEN, { turnM: COROS_TURN_M, plateauM: 1, dipRatio: COROS_DIP_RATIO });
        expect(spans.map((span) => [span.startIndex, span.endIndex, span.grade, span.gain, span.loss])).toEqual([
            [1, 6, -10, 0, 50],
            [7, 18, 7, 80, 0]
        ]);
        expect(spans[0].length).toBeCloseTo(500.935, 6);
        expect(spans[1].length).toBeCloseTo(1102.057, 6);
    });

    it('merges a 12 m dip but splits a 20 m one in a 2 x 36 m climb (proportional rule, not absolute tolerance)', () => {
        const climb = (dip: number): ClimbProfilePoint[] => {
            const points: ClimbProfilePoint[] = [{ d: 0, a: 100 }];
            for (let step = 1; step <= 20; step++) {
                points.push({ d: step * 50, a: 100 + (36 * step) / 20 });
            }
            for (let step = 1; step <= 10; step++) {
                points.push({ d: 1000 + step * 20, a: 136 - (dip * step) / 10 });
            }
            for (let step = 1; step <= 20; step++) {
                points.push({ d: 1200 + step * 50, a: 136 - dip + (36 * step) / 20 });
            }
            return points;
        };
        const merged = detectClimbSpans(climb(12), { dipRatio: 0.4, dipTolerance: Number.POSITIVE_INFINITY });
        expect(merged).toHaveLength(1);
        expect(merged[0].startIndex).toBe(0);
        expect(merged[0].elevationChange).toBeCloseTo(60, 6);
        expect(merged[0].gain).toBeCloseTo(72, 6);
        expect(merged[0].loss).toBeCloseTo(12, 6);

        const split = detectClimbSpans(climb(20), { dipRatio: 0.4, dipTolerance: Number.POSITIVE_INFINITY }).filter((span) => span.direction === 1);
        expect(split).toHaveLength(2);
        expect(split.map((span) => span.elevationChange)).toEqual([36, 36]);
    });

    it('trims the flat points at both ends of a span', () => {
        const data: ClimbProfilePoint[] = [
            { d: 0, a: 100 },
            { d: 10, a: 100 },
            { d: 20, a: 110 },
            { d: 30, a: 120 },
            { d: 40, a: 120 },
            { d: 50, a: 120 }
        ];
        const spans = detectClimbSpans(data, { plateauM: 1, dipRatio: 0.4, dipTolerance: Number.POSITIVE_INFINITY });
        expect(spans).toHaveLength(1);
        expect(spans[0]).toMatchObject({ startIndex: 1, endIndex: 3, elevationChange: 20, gain: 20, loss: 0 });
        expect(spans[0].length).toBe(20);
        expect(spans[0].avgGrade).toBe(100);
    });

    it('applies the absolute dip tolerance setting as a cap', () => {
        const data = profile([1000, 6], [200, -5], [1000, 6]);
        // 10 m is under the proportional limit but over a 5 m absolute cap
        expect(findClimbs(data, { ...DEFAULT_CLIMB_OPTIONS, dipTolerance: 5 })).toHaveLength(2);
        expect(findClimbs(data, { ...DEFAULT_CLIMB_OPTIONS, dipTolerance: 15 })).toHaveLength(1);
    });

    it('keeps old findClimbs options working and applies a minimum length', () => {
        // the old regression cases: a gentle climb is ignored, a small hill needs minGain
        expect(findClimbs(profile([5000, 2]))).toEqual([]);
        expect(findClimbs(profile([500, 5], [500, -5]))).toEqual([]);
        expect(findClimbs(profile([500, 5], [500, -5]), { ...DEFAULT_CLIMB_OPTIONS, minGain: 20 })).toHaveLength(1);
        // 150 m is under the default 200 m minimum
        const short = profile([150, 20]);
        expect(findClimbs(short, { ...DEFAULT_CLIMB_OPTIONS, minGain: 10, minAvgGrade: 3 })).toEqual([]);
        expect(findClimbs(short, { ...DEFAULT_CLIMB_OPTIONS, minGain: 10, minAvgGrade: 3, minLength: 100 })).toHaveLength(1);
    });
});

describe('profile ascents', () => {
    it('reports the golden ascent at its trimmed valley and summit, with the settings minimum gain', () => {
        expect(detectAscents(GOLDEN, { minGain: 50, dipTolerance: 80 })).toEqual([
            { startIndex: 7, endIndex: 18, gain: 80, highestElevation: 210, highestPointIndex: 18 }
        ]);
        expect(detectAscents(GOLDEN, { minGain: 100, dipTolerance: 80 })).toEqual([]);
    });

    it('merges a small proportional dip and splits a big one across two ascents', () => {
        const data: ClimbProfilePoint[] = [
            { d: 0, a: 100 },
            { d: 500, a: 136 },
            { d: 700, a: 124 },
            { d: 1200, a: 160 },
            { d: 1400, a: 110 }
        ];
        expect(detectAscents(data, { minGain: 40, dipTolerance: 80 })).toEqual([
            { startIndex: 0, endIndex: 3, gain: 60, highestElevation: 160, highestPointIndex: 3 }
        ]);
        const split: ClimbProfilePoint[] = [
            { d: 0, a: 100 },
            { d: 500, a: 136 },
            { d: 700, a: 116 },
            { d: 1200, a: 152 },
            { d: 1400, a: 110 }
        ];
        expect(detectAscents(split, { minGain: 30, dipTolerance: 80 }).map((ascent) => [ascent.startIndex, ascent.endIndex])).toEqual([
            [0, 1],
            [2, 3]
        ]);
    });
});

/** A smooth 4 % climb of 3 km, a point every 15 m, with the +-1 m noise of a DEM read back as whole metres. */
function noisyClimb(): ClimbProfilePoint[] {
    let seed = 7;
    const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    return Array.from({ length: 201 }, (_, index) => ({ d: index * 15, a: Math.round(100 + index * 0.6 + (random() - 0.5) * 2) }));
}

describe('profile detection on noisy altitudes', () => {
    it('breaks a smooth climb into pieces when read as the watch does', () => {
        expect(detectClimbSpans(noisyClimb(), { turnM: COROS_TURN_M, plateauM: 0 }).filter((span) => span.direction === 1).length).toBeGreaterThan(1);
    });

    it('keeps it whole once the altitude is smoothed over a few points and the hysteresis is that of a profile', () => {
        const spans = detectClimbSpans(noisyClimb(), { turnM: PROFILE_TURN_M, smoothM: PROFILE_SMOOTH_M, plateauM: 0 }).filter((span) => span.direction === 1);
        expect(spans).toHaveLength(1);
        expect(spans[0].length).toBeGreaterThan(2800);
    });

    it('reads the net climb off the real altitudes of the ends, not the smoothed ones', () => {
        const data = noisyClimb();
        const [span] = detectClimbSpans(data, { turnM: PROFILE_TURN_M, smoothM: PROFILE_SMOOTH_M, plateauM: 0 });
        expect(span.elevationChange).toBe(data[span.endIndex].a - data[span.startIndex].a);
    });

    it('smoothing changes nothing on a profile that has none to do', () => {
        const data = profile([1000, 6], [200, -5], [1000, 6]);
        expect(detectClimbSpans(data, { smoothM: 0 })).toEqual(detectClimbSpans(data, {}));
    });

    it('reports the net climb of a climb with a dip in it, not the sum of its rises', () => {
        const data = profile([1000, 6], [100, -5], [1000, 6]);
        const [climb] = findClimbs(data);
        expect(climb.gain).toBeCloseTo(data[climb.endIndex].a - data[climb.startIndex].a, 6);
    });
});
