// The Valhalla `round_trip` action: loops of a given length from a place, offline only. This builds the request and reads the answer;
// the call itself is `packageService.roundTrip`. Pure: nothing here may import NativeScript.
import type { MapPos } from '~/utils/geo';
import { decompress } from '~/utils/polyline';

/** The warnings of `round_trip` that say why the loops are not what was asked for. */
export const LOOP_WARNING_LENGTH = 403;
export const LOOP_WARNING_NO_ELEVATION = 404;
export const LOOP_WARNING_OVERLAP = 405;
export const LOOP_WARNING_ELEVATION = 406;
export const LOOP_WARNING_PLACES_GAIN = 407;

export type LoopProfile = 'bicycle' | 'pedestrian';

export interface LoopOptions {
    /** kilometers */
    length: number;
    candidates: number;
    /** the same seed asks the same loops, another one asks others */
    seed: number;
    /** meters of climb wanted, none when missing or 0 */
    gainTarget?: number;
    /** share of `gainTarget`, `0.3` is 30% */
    gainTolerance?: number;
    /** share of `length` */
    lengthTolerance?: number;
    /** degrees clockwise from north: the far point of the loops is on this side of the start */
    heading?: number;
    /** repair U-turns and small loops. Defaults to on for a bike: out and back along a trail is normal on foot. */
    avoidDefects?: boolean;
}

export interface LoopRequestParams {
    /** where the loop starts */
    start: MapPos;
    /** where the person is, when that is not where the loop starts: they go to `start` first, and come back from it */
    approach?: MapPos;
    /** places the loop has to pass */
    via?: MapPos[];
    profile: LoopProfile;
    /** Valhalla `costing_options` of the profile */
    costingOptions: object;
    options: LoopOptions;
}

const place = ({ lat, lon }: MapPos) => ({ lat, lon });

export function buildLoopRequest({ approach, costingOptions, options, profile, start, via = [] }: LoopRequestParams) {
    const avoidDefects = options.avoidDefects ?? profile === 'bicycle';
    return {
        // with an approach the person starts there and the loop is round the start: the server wants the person first
        locations: [...(approach ? [place(approach)] : []), place(start), ...via.map(place)],
        costing: profile,
        costing_options: costingOptions,
        round_trip: {
            length: options.length,
            candidates: options.candidates,
            seed: options.seed,
            ...(options.lengthTolerance != null ? { length_tolerance: options.lengthTolerance } : {}),
            ...(options.heading != null ? { heading: options.heading } : {}),
            ...(avoidDefects ? {} : { avoid_defects: false }),
            ...(approach ? { approach: true } : {}),
            ...(options.gainTarget ? { elevation_gain: { target: options.gainTarget, tolerance: options.gainTolerance ?? 0.3 } } : {})
        },
        directions_type: 'none'
    } as {
        locations: { lat: number; lon: number }[];
        costing: LoopProfile;
        costing_options: object;
        round_trip: {
            length: number;
            candidates: number;
            seed: number;
            length_tolerance?: number;
            heading?: number;
            avoid_defects?: boolean;
            approach?: boolean;
            elevation_gain?: { target: number; tolerance: number };
        };
        directions_type: string;
    };
}

export interface Loop {
    /** 1 is the best one Valhalla found */
    rank: number;
    positions: MapPos[];
    lengthKm: number;
    timeSeconds: number;
    /** the length against the one asked for, as a share: `-0.05` is 5% too short */
    lengthError: number;
    /** the share of the loop on ways it uses more than once */
    overlap: number;
    /** meters */
    gain: number;
    loss: number;
    crossings: number;
    /** the far point the loop was built around, none when the places to pass made it needless */
    turnaround?: MapPos;
}

interface AnswerTrip {
    summary: { length: number; time: number };
    legs: { shape: string }[];
    warnings?: { code: number }[];
    round_trip?: { length_error: number; overlap: number; elevation_gain: number; elevation_loss: number; crossings: number; turnaround?: MapPos };
}

function loopOf(trip: AnswerTrip, rank: number): Loop {
    const positions: MapPos[] = [];
    for (const leg of trip.legs) {
        const points = decompress(leg.shape, 6);
        // a leg starts where the one before it ended
        positions.push(...(positions.length ? points.slice(1) : points));
    }
    const info = trip.round_trip;
    return {
        rank,
        positions,
        lengthKm: trip.summary.length,
        timeSeconds: trip.summary.time,
        lengthError: info?.length_error ?? 0,
        overlap: info?.overlap ?? 0,
        gain: info?.elevation_gain ?? 0,
        loss: info?.elevation_loss ?? 0,
        crossings: info?.crossings ?? 0,
        turnaround: info?.turnaround ? { lat: info.turnaround.lat, lon: info.turnaround.lon } : undefined
    };
}

/** The best loop is `trip`, the others `alternates`. An answer without a `trip` (447: no loop could be found) has no loops. */
export function parseLoopAnswer(answer: string | object): { loops: Loop[]; warnings: number[] } {
    // the bridge hands back the JSON of a method that answers with a string already parsed
    const json = (typeof answer === 'string' ? JSON.parse(answer) : answer) as { trip?: AnswerTrip; alternates?: { trip: AnswerTrip }[]; warnings?: { code: number }[] };
    if (!json.trip) {
        return { loops: [], warnings: [] };
    }
    const trips = [json.trip, ...(json.alternates ?? []).map((alternate) => alternate.trip)];
    return {
        loops: trips.map((trip, index) => loopOf(trip, index + 1)),
        warnings: (json.trip.warnings ?? json.warnings ?? []).map((warning) => warning.code)
    };
}
