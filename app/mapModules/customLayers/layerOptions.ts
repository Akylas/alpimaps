// The settings of a layer the options sheet edits, and how one is written on the layer.
import type { MassifLayer } from '@nativescript-community/ui-massifmaps/api';
import { Color } from '@nativescript/core';

/** A setting of a layer, shown in its options sheet and persisted as `${name}_<option>`. */
export interface LayerOption {
    /** a slider unless told otherwise */
    type?: 'slider' | 'color' | 'enum' | 'switch';
    min?: number;
    max?: number;
    step?: number;
    /** what the layer is at while no setting exists */
    default?: number | string | boolean;
    /** the style parameter that carries it on the woven layer, where unset is the style's own value; `default` backs a stacked layer */
    styleParameter?: string;
    /** an enum's constant names */
    values?: readonly string[];
    transform?: (value) => unknown;
    transformBack?: (value) => unknown;
    /** for an option that is not a layer property of its own name */
    read?: (layer: MassifLayer) => number;
    write?: (layer: MassifLayer, value) => void;
}

// a colour is edited as css, the layer takes argb
export const colorOption = {
    type: 'color',
    default: '#000000',
    transform: (color: string) => new Color(color).argb,
    transformBack: (argb: number) => new Color(argb).hex
} satisfies LayerOption;

/** Writes an option's value on a layer, through its transform. */
export function writeLayerOption(layer: MassifLayer, name: string, option: LayerOption, value) {
    const written = option.transform ? option.transform(value) : value;
    if (option.write) {
        option.write(layer, written);
    } else {
        layer.set(name, written);
    }
}
