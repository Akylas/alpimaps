// The native slider works in whole steps and throws on a value off its grid: a fractional step scales the whole range by a factor.
// Logic only, tested next to it.

export interface SliderRange {
    min: number;
    max: number;
    /** none (or zero): a hundred steps of the range */
    step?: number;
}

export interface SliderScale {
    /** what the range is multiplied by */
    factor: number;
    /** the decimals of a value of the range, for its label */
    decimals: number;
    min: number;
    max: number;
    step: number;
}

export function sliderScale({ min, max, step }: SliderRange): SliderScale {
    const actualStep = step > 0 ? step : (max - min) / 100;
    const factor = actualStep >= 1 ? 1 : Math.round(1 / actualStep);
    const decimals = factor === 1 ? 0 : Math.min((String(actualStep).split('.')[1] ?? '').length, 4);
    return { factor, decimals, min: Math.round(min * factor), max: Math.round(max * factor), step: Math.max(actualStep * factor, 1) };
}

/** What the native slider is set to for a value: on its grid and inside its range. */
export function toSliderValue(scale: SliderScale, value: number): number {
    const snapped = scale.min + Math.round((value * scale.factor - scale.min) / scale.step) * scale.step;
    return Math.min(scale.max, Math.max(scale.min, snapped));
}

/** The value for what the native slider says. */
export function fromSliderValue(scale: SliderScale, sliderValue: number): number {
    return Number((sliderValue / scale.factor).toPrecision(12));
}
