// What a loop is asked with: the ranges of its sliders and the directions its heading goes through. Pure: nothing here may import NativeScript.
import type { LoopProfile } from '~/features/loops/loopRequest';

/** kilometers; the max is what the offline service accepts (`service_limits.round_trip.max_distance` of valhalla.json) */
export const LOOP_LENGTH_RANGE: { [profile in LoopProfile]: { min: number; max: number; default: number } } = {
    pedestrian: { min: 2, max: 60, default: 8 },
    bicycle: { min: 10, max: 150, default: 40 }
};

/** meters of climb: the target slider of the panel */
export const LOOP_GAIN_RANGE = { min: 0, max: 3000, step: 50 };

/** The far point of the loops is on this side of the start: degrees clockwise from north, N to NW. None is any direction. */
export const HEADINGS = [0, 45, 90, 135, 180, 225, 270, 315];

export function defaultLength(profile: LoopProfile) {
    return LOOP_LENGTH_RANGE[profile].default;
}

export function clampLength(profile: LoopProfile, length: number) {
    const { max, min } = LOOP_LENGTH_RANGE[profile];
    return Math.min(Math.max(length, min), max);
}

/** The chip of the direction turns: any direction, then north round to north west, then any again. */
export function nextHeading(heading: number | undefined): number | undefined {
    const index = HEADINGS.indexOf(heading);
    return index < 0 ? HEADINGS[0] : HEADINGS[index + 1];
}
