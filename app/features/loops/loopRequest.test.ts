import { describe, expect, it } from 'vitest';
import { LOOP_WARNING_ELEVATION, LOOP_WARNING_LENGTH, buildLoopRequest, parseLoopAnswer } from '~/features/loops/loopRequest';

const start = { lat: 45.19, lon: 5.72 };
const approach = { lat: 45.18, lon: 5.7 };
const costingOptions = { bicycle: { use_hills: 0.5 } };
const options = { length: 40, candidates: 6, seed: 3 };

describe('buildLoopRequest', () => {
    it('asks one loop start and the length in kilometers, with the costing options of the profile', () => {
        const body = buildLoopRequest({ start, profile: 'bicycle', costingOptions, options });
        expect(body).toEqual({
            locations: [{ lat: 45.19, lon: 5.72 }],
            costing: 'bicycle',
            costing_options: costingOptions,
            round_trip: { length: 40, candidates: 6, seed: 3 },
            directions_type: 'none'
        });
    });

    it('puts the places to pass after the start', () => {
        const via = [{ lat: 45.3, lon: 5.9 }];
        const body = buildLoopRequest({ start, via, profile: 'bicycle', costingOptions, options });
        expect(body.locations).toEqual([start, ...via]);
    });

    it('puts the person first when the loop starts away from them, and says so', () => {
        const body = buildLoopRequest({ start, approach, via: [{ lat: 45.3, lon: 5.9 }], profile: 'bicycle', costingOptions, options });
        expect(body.locations).toEqual([approach, start, { lat: 45.3, lon: 5.9 }]);
        expect(body.round_trip.approach).toBe(true);
    });

    it('asks an elevation gain only when a target is set, with its tolerance', () => {
        expect(buildLoopRequest({ start, profile: 'bicycle', costingOptions, options: { ...options, gainTarget: 0 } }).round_trip.elevation_gain).toBeUndefined();
        const body = buildLoopRequest({ start, profile: 'bicycle', costingOptions, options: { ...options, gainTarget: 600, gainTolerance: 0.2 } });
        expect(body.round_trip.elevation_gain).toEqual({ target: 600, tolerance: 0.2 });
    });

    it('keeps the heading, 0 (north) included', () => {
        expect(buildLoopRequest({ start, profile: 'bicycle', costingOptions, options: { ...options, heading: 0 } }).round_trip.heading).toBe(0);
        expect(buildLoopRequest({ start, profile: 'bicycle', costingOptions, options }).round_trip.heading).toBeUndefined();
    });

    it('lets a walker out and back, round a summit: only a bike has defects to repair', () => {
        expect(buildLoopRequest({ start, profile: 'pedestrian', costingOptions, options }).round_trip.avoid_defects).toBe(false);
        expect(buildLoopRequest({ start, profile: 'bicycle', costingOptions, options }).round_trip.avoid_defects).toBeUndefined();
        expect(buildLoopRequest({ start, profile: 'bicycle', costingOptions, options: { ...options, avoidDefects: false } }).round_trip.avoid_defects).toBe(false);
    });
});

// two loops of three points: polyline6 of (45.19, 5.72) (45.2, 5.73) (45.19, 5.74), then the way back
const GO = '_vdeuA_{b|I_pR_pR~oR_pR';
const BACK = '_vdeuA_}i}I~oR~oR_pR~oR';
const trip = (extra: object, summary = { length: 12.5, time: 3600 }) => ({
    summary,
    legs: [{ shape: GO }, { shape: BACK }],
    round_trip: { length_error: -0.02, overlap: 0.1, elevation_gain: 420, elevation_loss: 418, crossings: 1, turnaround: { lat: 45.2, lon: 5.73 }, ...extra }
});

describe('parseLoopAnswer', () => {
    it('ranks the best loop first, then the alternates, with the line of all the legs joined', () => {
        const answer = JSON.stringify({ trip: trip({}), alternates: [{ trip: trip({ overlap: 0.4 }, { length: 13, time: 3700 }) }] });
        const { loops } = parseLoopAnswer(answer);
        expect(loops.map((loop) => loop.rank)).toEqual([1, 2]);
        expect(loops[0]).toMatchObject({ lengthKm: 12.5, timeSeconds: 3600, lengthError: -0.02, overlap: 0.1, gain: 420, loss: 418, crossings: 1 });
        expect(loops[1].overlap).toBe(0.4);
        // 3 points out, 3 back, the shared point once
        expect(loops[0].positions).toHaveLength(5);
        expect(loops[0].positions[0]).toEqual({ lat: 45.19, lon: 5.72 });
        expect(loops[0].positions[4]).toEqual({ lat: 45.19, lon: 5.72 });
        expect(loops[0].turnaround).toEqual({ lat: 45.2, lon: 5.73 });
    });

    it('reads the answer the bridge has already parsed as well as the string', () => {
        const answer = { trip: trip({}) };
        expect(parseLoopAnswer(answer).loops).toHaveLength(1);
        expect(parseLoopAnswer(answer)).toEqual(parseLoopAnswer(JSON.stringify(answer)));
    });

    it('has no turnaround when the places to pass were far enough apart', () => {
        const { loops } = parseLoopAnswer(JSON.stringify({ trip: trip({ turnaround: undefined }) }));
        expect(loops[0].turnaround).toBeUndefined();
    });

    it('reports the warnings of the answer by code', () => {
        const answer = JSON.stringify({
            trip: {
                ...trip({}),
                warnings: [
                    { code: 403, text: 'x' },
                    { code: 406, text: 'y' }
                ]
            }
        });
        const { warnings } = parseLoopAnswer(answer);
        expect(warnings).toEqual([LOOP_WARNING_LENGTH, LOOP_WARNING_ELEVATION]);
    });

    it('is empty, not an error, when Valhalla found no loop', () => {
        expect(parseLoopAnswer(JSON.stringify({ error_code: 447, error: 'No round trip could be found for input' })).loops).toEqual([]);
    });
});
