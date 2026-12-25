/** COROS route-hill climb segmentation (specs/route-hill-alerts.md section 9). Pure: nothing here may import NativeScript. */

export interface ClimbProfilePoint {
    /** metres from the start */
    d: number;
    /** metres above sea level */
    a: number;
}

export interface ClimbSpan {
    startIndex: number;
    endIndex: number;
    startDistance: number;
    endDistance: number;
    /** metres */
    length: number;
    /** end altitude minus start altitude, metres */
    elevationChange: number;
    /** sum of the positive altitude steps over the span, metres */
    gain: number;
    /** sum of the negative altitude steps as a positive number, metres */
    loss: number;
    /** signed %, elevationChange / length */
    avgGrade: number;
    /** signed whole percent, rounded half away from zero */
    grade: number;
    direction: 1 | -1;
}

export interface ClimbDetectorOptions {
    /** metres of reversal needed before a turning point is confirmed (default 2) */
    turnM?: number;
    /** metres around the end altitude that are trimmed from a span (default 1) */
    plateauM?: number;
    /** a dip smaller than this share of the smaller neighbouring move is merged (default 0.4) */
    dipRatio?: number;
    /** absolute cap in metres on a dip that is merged (default Infinity) */
    dipTolerance?: number;
    /** shortest span kept, metres (default 0) */
    minLength?: number;
    /** metres each side over which the altitude is averaged before the turning points are looked for (default 0: the altitudes as they are) */
    smoothM?: number;
}

export const COROS_TURN_M = 2;
export const COROS_SUB_TURN_M = 1;
export const COROS_DIP_RATIO = 0.4;
export const COROS_PLATEAU_M = 1;
export const COROS_MIN_LENGTH_M = 200;
/**
 * What the profiles of the app need: the watch reads altitudes that were smoothed and sampled every 100 m, a profile has a point every 10 to 20 m of raw
 * DEM altitude that is a metre or two off, which the watch's 2 m hysteresis takes for climbs and dips.
 */
export const PROFILE_TURN_M = 3;
export const PROFILE_SMOOTH_M = 20;

/** The altitudes averaged over `halfWindow` metres each side of every point, by distance. Linear: a window that slides. */
export function smoothAltitudes(data: ArrayLike<ClimbProfilePoint>, halfWindow: number): Float64Array {
    const count = data.length;
    const out = new Float64Array(count);
    let low = 0;
    let high = 0;
    let sum = 0;
    for (let index = 0; index < count; index++) {
        const distance = Number(data[index].d);
        while (high < count && Number(data[high].d) <= distance + halfWindow) {
            sum += Number(data[high].a);
            high++;
        }
        while (Number(data[low].d) < distance - halfWindow) {
            sum -= Number(data[low].a);
            low++;
        }
        out[index] = sum / (high - low);
    }
    return out;
}

/**
 * The index within `halfWindow` metres of `index`, and inside `[lowest, highest]`, where the real altitude is lowest (`sign` -1) or highest (1). On a tie the
 * one nearest the inside of the span: the last for its start, the first for its end.
 */
function snapToExtreme(data: ArrayLike<ClimbProfilePoint>, real: Float64Array, index: number, halfWindow: number, sign: 1 | -1, lowest: number, highest: number, isStart: boolean): number {
    const distance = Number(data[index].d);
    let best = index;
    for (let candidate = Math.max(0, lowest); candidate <= Math.min(data.length - 1, highest); candidate++) {
        if (Math.abs(Number(data[candidate].d) - distance) > halfWindow) {
            continue;
        }
        const better = sign * real[candidate] - sign * real[best];
        if (better > 0 || (better === 0 && isStart && candidate > best)) {
            best = candidate;
        }
    }
    return best;
}

/** Round half away from zero, the rounding the native code uses. */
export function roundHalfAway(value: number): number {
    return value >= 0 ? Math.floor(value + 0.5) : -Math.floor(-value + 0.5);
}

/** Turning points of the altitude between `lo` and `hi` (both included, ascending): a reversal needs `h` metres, a plateau ends at its last point. */
export function turningPoints(z: ArrayLike<number>, lo: number, hi: number, h: number): number[] {
    const out: number[] = [lo];
    let direction = 0;
    let extreme = lo;
    for (let index = lo + 1; index <= hi; index++) {
        if (direction === 0) {
            if (z[index] - z[extreme] >= h) {
                direction = 1;
                extreme = index;
            } else if (z[extreme] - z[index] >= h) {
                direction = -1;
                extreme = index;
            }
        } else if (direction === 1) {
            if (z[index] >= z[extreme]) {
                extreme = index;
            } else if (z[extreme] - z[index] >= h) {
                out.push(extreme);
                direction = -1;
                extreme = index;
            }
        } else if (z[index] <= z[extreme]) {
            extreme = index;
        } else if (z[index] - z[extreme] >= h) {
            out.push(extreme);
            direction = 1;
            extreme = index;
        }
    }
    const last = direction !== 0 ? extreme : hi;
    if (out[out.length - 1] !== last) {
        out.push(last);
    }
    if (out[out.length - 1] !== hi) {
        out.push(hi);
    }
    return out;
}

/** Removes a dip between two moves of the same direction when it is smaller than `dipRatio` of the smaller of them and no larger than `dipTolerance`. Linear: a stack of the last four points. */
export function mergeDips(z: ArrayLike<number>, points: readonly number[], dipRatio: number, dipTolerance: number = Number.POSITIVE_INFINITY): number[] {
    const stack: number[] = [];
    for (const point of points) {
        stack.push(point);
        while (stack.length >= 4) {
            const size = stack.length;
            const a = z[stack[size - 4]];
            const b = z[stack[size - 3]];
            const c = z[stack[size - 2]];
            const d = z[stack[size - 1]];
            const dip = Math.abs(c - b);
            if ((b - a) * (d - c) > 0 && dip < dipRatio * Math.min(Math.abs(b - a), Math.abs(d - c)) && dip <= dipTolerance) {
                stack.splice(size - 3, 2);
            } else {
                break;
            }
        }
    }
    return stack;
}

/**
 * Finds the climb and descent spans of a profile: 2 m hysteresis turning points, proportional dip merge, plateau trimming, then `minLength`. Linear in the number of points.
 */
export function detectClimbSpans(data: ArrayLike<ClimbProfilePoint>, options: ClimbDetectorOptions = {}): ClimbSpan[] {
    if (!data || !Number.isFinite(data.length) || data.length < 2) {
        return [];
    }
    const count = data.length;
    // the altitudes as they are: the ends of a span are read off them
    const real = new Float64Array(count);
    for (let index = 0; index < count; index++) {
        real[index] = Number(data[index]?.a);
    }
    const altitudes = options.smoothM ? smoothAltitudes(data, options.smoothM) : real;
    const turnM = options.turnM ?? COROS_TURN_M;
    const plateauM = options.plateauM ?? COROS_PLATEAU_M;
    const dipRatio = options.dipRatio ?? COROS_DIP_RATIO;
    const dipTolerance = options.dipTolerance ?? Number.POSITIVE_INFINITY;
    const minLength = options.minLength ?? 0;
    const turns = mergeDips(altitudes, turningPoints(altitudes, 0, count - 1, turnM), dipRatio, dipTolerance);
    const spans: ClimbSpan[] = [];
    for (let position = 0; position + 1 < turns.length; position++) {
        const from = turns[position];
        const to = turns[position + 1];
        if (altitudes[to] === altitudes[from]) {
            continue;
        }
        let start = from;
        while (start < to && Math.abs(altitudes[start + 1] - altitudes[from]) <= plateauM) {
            start++;
        }
        let end = to;
        while (end > start && Math.abs(altitudes[end - 1] - altitudes[to]) <= plateauM) {
            end--;
        }
        if (altitudes !== real) {
            // smoothing rounds off a foot and a summit: they are where the real altitude is lowest and highest around them
            const rising = altitudes[to] > altitudes[from];
            const snappedStart = snapToExtreme(data, real, start, options.smoothM, rising ? -1 : 1, 0, end - 1, true);
            end = snapToExtreme(data, real, end, options.smoothM, rising ? 1 : -1, snappedStart + 1, count - 1, false);
            start = snappedStart;
        }
        if (end <= start) {
            continue;
        }
        const startDistance = Number(data[start].d);
        const endDistance = Number(data[end].d);
        const length = endDistance - startDistance;
        if (!(length > 0) || length < minLength) {
            continue;
        }
        const elevationChange = real[end] - real[start];
        const avgGrade = (elevationChange / length) * 100;
        if (!Number.isFinite(avgGrade)) {
            continue;
        }
        let gain = 0;
        let loss = 0;
        for (let index = start; index < end; index++) {
            const step = altitudes[index + 1] - altitudes[index];
            if (step > 0) {
                gain += step;
            } else if (step < 0) {
                loss -= step;
            }
        }
        spans.push({
            startIndex: start,
            endIndex: end,
            startDistance,
            endDistance,
            length,
            elevationChange,
            gain,
            loss,
            avgGrade,
            grade: roundHalfAway(avgGrade),
            direction: altitudes[end] > altitudes[start] ? 1 : -1
        });
    }
    return spans;
}

export interface AscentDetectionOptions {
    /** metres of elevation a climb has to gain (net) */
    minGain: number;
    /** absolute cap in metres on a dip that is merged */
    dipTolerance?: number;
    dipRatio?: number;
    minLength?: number;
}

export interface DetectedAscent {
    startIndex: number;
    endIndex: number;
    gain: number;
    highestElevation: number;
    highestPointIndex: number;
}

/** Upward spans with at least `minGain` metres of net climb, in profile order, read the way a profile needs (smoothed). `gain` is that net climb. Exact endpoints are kept (`plateauM` 0) so a climb starts and ends at its real valley and summit. */
export function detectAscents(data: ArrayLike<ClimbProfilePoint>, options: AscentDetectionOptions): DetectedAscent[] {
    const spans = detectClimbSpans(data, {
        turnM: PROFILE_TURN_M,
        smoothM: PROFILE_SMOOTH_M,
        plateauM: 0,
        dipRatio: options.dipRatio ?? COROS_DIP_RATIO,
        dipTolerance: options.dipTolerance,
        minLength: options.minLength ?? 0
    });
    const ascents: DetectedAscent[] = [];
    for (const span of spans) {
        if (span.direction !== 1 || !(span.elevationChange >= options.minGain)) {
            continue;
        }
        ascents.push({
            startIndex: span.startIndex,
            endIndex: span.endIndex,
            gain: span.elevationChange,
            highestElevation: Math.round(Number(data[span.endIndex].a)),
            highestPointIndex: span.endIndex
        });
    }
    return ascents;
}
