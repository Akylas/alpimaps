/** meters between the round elevations the axis may mark, smallest first */
const ROUND_STEPS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
/** the share of the range a round elevation keeps from each extreme, for the labels not to touch */
const EDGE_SHARE = 0.2;

/** The elevations the profile's axis marks: the lowest, the highest, and a round one between them when there is room for it. */
export function axisElevations(min: number, max: number): number[] {
    const range = max - min;
    if (!(range > 0)) {
        return [min];
    }
    const step = ROUND_STEPS.find((candidate) => candidate >= range / 3) ?? ROUND_STEPS[ROUND_STEPS.length - 1];
    const middle = (min + max) / 2;
    const first = Math.ceil((min + range * EDGE_SHARE) / step);
    const last = Math.floor((max - range * EDGE_SHARE) / step);
    let round: number | undefined;
    for (let multiple = first; multiple <= last; multiple++) {
        // `|| 0`: the multiple of -0 is not a mark to write as "-0"
        const value = multiple * step || 0;
        if (round === undefined || Math.abs(value - middle) < Math.abs(round - middle)) {
            round = value;
        }
    }
    return round === undefined ? [min, max] : [min, round, max];
}
