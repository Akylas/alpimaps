export type MoonShape = 'new' | 'crescent' | 'quarter' | 'gibbous' | 'full';

export interface MoonPhaseName {
    shape: MoonShape;
    /** null for the new and the full moon, which are neither */
    waxing: boolean | null;
}

const SHAPES: MoonShape[] = ['new', 'crescent', 'quarter', 'gibbous', 'full', 'gibbous', 'quarter', 'crescent'];

/** `phase` is suncalc's: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
export function moonPhaseName(phase: number): MoonPhaseName {
    const step = Math.round(phase * 8) % 8;
    const shape = SHAPES[step];
    return { shape, waxing: shape === 'new' || shape === 'full' ? null : step < 4 };
}

/** The stretches of a day under the horizon, in indexes of `altitudes` (cut where the line crosses it). */
export function nightRanges(altitudes: number[]): [number, number][] {
    const ranges: [number, number][] = [];
    let start: number = null;
    altitudes.forEach((altitude, index) => {
        const below = altitude < 0;
        if (below && start === null) {
            start = index === 0 ? 0 : index - 1 + altitudes[index - 1] / (altitudes[index - 1] - altitude);
        } else if (!below && start !== null) {
            ranges.push([start, index - 1 + altitudes[index - 1] / (altitudes[index - 1] - altitude)]);
            start = null;
        }
    });
    if (start !== null) {
        ranges.push([start, altitudes.length - 1]);
    }
    return ranges;
}

/** From sunrise to sunset, in seconds; null where the sun does not do both that day. */
export function daylightSeconds(sunrise: number, sunset: number): number | null {
    return Number.isNaN(sunrise) || Number.isNaN(sunset) ? null : Math.max(0, (sunset - sunrise) / 1000);
}

/** What is left of the daylight after `time`, in seconds. */
export function daylightLeftSeconds(time: number, sunrise: number, sunset: number): number | null {
    const total = daylightSeconds(sunrise, sunset);
    return total === null ? null : Math.max(0, Math.min((sunset - time) / 1000, total));
}
