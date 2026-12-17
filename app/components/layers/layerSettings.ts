// What the layer settings page shows of an option (COMPONENTS.md, "Sheet with pages"): the slider it is drawn with, where a value stands,
// what the chip and the ends of the track say. Logic only, tested next to it.
import type { Readable, Writable } from 'svelte/store';
import type { LayerOption } from '~/mapModules/CustomLayersModule';

const ANGLE_OPTION = 'illuminationDirection';

/** The native slider works in whole steps: a fractional step scales the range by this. */
function stepFactor(option: LayerOption) {
    return option.step < 1 ? Math.round(1 / option.step) : 1;
}

function roundTo(value: number, decimals: number) {
    const power = 10 ** decimals;
    return Math.round(value * power) / power;
}

export function sliderScale(option: LayerOption) {
    const factor = stepFactor(option);
    return { min: Math.round(option.min * factor), max: Math.round(option.max * factor), step: Math.max(Math.round((option.step ?? 0.01) * factor), 1), factor };
}

/** What the native slider is set to for a value of the option (whole steps, inside the range). */
export function toSliderValue(option: LayerOption, value: number): number {
    const { min, max, factor } = sliderScale(option);
    return Math.min(max, Math.max(min, Math.round(value * factor)));
}

/** The value of the option for what the native slider says. */
export function fromSliderValue(option: LayerOption, sliderValue: number): number {
    const { factor } = sliderScale(option);
    return roundTo(sliderValue / factor, String(factor).length - 1);
}

/** Where a value is on the track, 0 to 1: the tick of the default. */
export function optionPosition(option: LayerOption, value: number): number {
    return (Math.min(option.max, Math.max(option.min, value)) - option.min) / (option.max - option.min);
}

/** A value as the chip says it: an angle in degrees, a fractional one with two decimals. */
export function formatOptionValue(name: string, option: LayerOption, value: number): string {
    if (name === ANGLE_OPTION) {
        return `${Math.round(value)}°`;
    }
    return option.step < 1 ? value.toFixed(2) : String(Math.round(value));
}

/** The word under each end of the track: the range. */
export function optionCaptions(name: string, option: LayerOption): { left: string; right: string } {
    const unit = name === ANGLE_OPTION ? '°' : '';
    return { left: `${roundTo(option.min, 2)}${unit}`, right: `${roundTo(option.max, 2)}${unit}` };
}

/** The same shape as a `settingsStore`, so a row can reset it; `overridden` says the layer has a value of its own, not the style's or the default. */
export interface OptionStore extends Writable<number | string | boolean> {
    reset: () => void;
    overridden: Readable<boolean>;
}
