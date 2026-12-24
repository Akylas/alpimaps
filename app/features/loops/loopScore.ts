// How well a loop is what was asked: one number the card shows and colours. Pure: nothing here may import NativeScript.
import type { Loop } from '~/features/loops/loopRequest';

/** share the length may be off before the loop counts for nothing on the length */
const LENGTH_ERROR_LIMIT = 0.3;
/** share of the loop walked twice that counts for nothing */
const OVERLAP_LIMIT = 0.5;
/** share the climb may be off the one asked before it counts for nothing */
const GAIN_ERROR_LIMIT = 0.6;

const WEIGHT_LENGTH = 0.4;
const WEIGHT_OVERLAP = 0.3;
const WEIGHT_GAIN = 0.3;

const closeness = (error: number, limit: number) => 1 - Math.min(Math.abs(error) / limit, 1);

/** 0 to 100. The climb weighs only when one was asked: the length and the overlap then share its part. */
export function loopScore(loop: Loop, { gainTarget }: { gainTarget: number }): number {
    const length = closeness(loop.lengthError, LENGTH_ERROR_LIMIT);
    const overlap = closeness(loop.overlap, OVERLAP_LIMIT);
    if (!gainTarget) {
        const total = (WEIGHT_LENGTH * length + WEIGHT_OVERLAP * overlap) / (WEIGHT_LENGTH + WEIGHT_OVERLAP);
        return Math.round(total * 100);
    }
    const gain = closeness((loop.gain - gainTarget) / gainTarget, GAIN_ERROR_LIMIT);
    return Math.round((WEIGHT_LENGTH * length + WEIGHT_OVERLAP * overlap + WEIGHT_GAIN * gain) * 100);
}

/** The hue of the badge of a score, in degrees: red at 0, green at 100. */
export function scoreHue(score: number) {
    return Math.round((Math.max(0, Math.min(score, 100)) / 100) * 120);
}

const SATURATION = 0.55;
const LIGHTNESS = 0.42;

/** The badge of a score as a hex colour: the same HSL as the loop generator of the SDK's examples. */
export function scoreColor(score: number) {
    const hue = scoreHue(score);
    const chroma = (1 - Math.abs(2 * LIGHTNESS - 1)) * SATURATION;
    const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
    const match = LIGHTNESS - chroma / 2;
    const [red, green, blue] = hue < 60 ? [chroma, second, 0] : [second, chroma, 0];
    const channel = (value: number) =>
        Math.round((value + match) * 255)
            .toString(16)
            .padStart(2, '0');
    return `#${channel(red)}${channel(green)}${channel(blue)}`;
}

/** `colour` (`#rrggbb`) as the `rgba()` the style takes for a line that lets the map through. */
export function withAlpha(colour: string, alpha: number) {
    const [red, green, blue] = [1, 3, 5].map((index) => parseInt(colour.slice(index, index + 2), 16));
    return `rgba(${red},${green},${blue},${alpha})`;
}
