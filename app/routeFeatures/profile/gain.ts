/** Cumulative ascent and descent of a profile. Pure: nothing here may import NativeScript. */

/**
 * Hysteresis over the samples: a turn-around only counts once it exceeds `filterStep`, so noise on flat ground
 * does not pile up into climb. Once a climb (or descent) has counted, more of it counts straight away: the
 * anchor follows it, so what is left under the step at the top is not lost when the slope turns or the line ends.
 * Feed the (smoothed) elevations in route order; `add` returns the running totals.
 */
export function createGainAccumulator(filterStep: number) {
    let ascent = 0;
    let descent = 0;
    let lastAltitude: number | null = null;
    // the way of the last counted move: 1 up, -1 down, 0 none yet
    let direction = 0;
    return {
        add(altitude: number) {
            if (lastAltitude === null) {
                lastAltitude = altitude;
            } else {
                const diff = altitude - lastAltitude;
                const rounded = Math.round(diff);
                const way = Math.sign(rounded);
                if (way !== 0 && (way === direction || Math.abs(rounded) > filterStep)) {
                    // the unrounded diff: the anchor moves by it, so counting the rounded one would count the rounding twice
                    if (way > 0) {
                        ascent += diff;
                    } else {
                        descent -= diff;
                    }
                    lastAltitude = altitude;
                    direction = way;
                }
            }
            return { ascent, descent };
        }
    };
}
