import { describe, expect, it } from 'vitest';
import { formatOptionValue, fromSliderValue, optionCaptions, optionPosition, toSliderValue } from './layerSettings';

const contrast = { min: 0, max: 1, step: 0.01, default: 0.5 };
const direction = { min: 0, max: 359, step: 1, default: 143 };
const bias = { min: 0, max: 5, step: 0.05, default: 1.2 };

describe('the slider of a layer option', () => {
    it('works in whole steps: a fractional step scales the range', () => {
        expect(toSliderValue(contrast, 0.5)).toBe(50);
        expect(toSliderValue(bias, 1.2)).toBe(24);
        expect(toSliderValue(direction, 143)).toBe(143);
    });

    it('keeps a value the layer answers in its range', () => {
        expect(toSliderValue(contrast, 3)).toBe(100);
        expect(toSliderValue(contrast, -1)).toBe(0);
    });

    it('comes back to the value of the option, without float noise', () => {
        expect(fromSliderValue(contrast, 57)).toBe(0.57);
        expect(fromSliderValue(bias, 24)).toBe(1.2);
        expect(fromSliderValue(direction, 143)).toBe(143);
    });

    it('draws the tick of the default where it is on the track', () => {
        expect(optionPosition(contrast, 0.5)).toBe(0.5);
        expect(optionPosition(direction, 0)).toBe(0);
        expect(optionPosition(bias, 1.25)).toBe(0.25);
    });
});

describe('what the chip and the ends say', () => {
    it('writes a fractional value with two decimals, a whole one as it is', () => {
        expect(formatOptionValue('contrast', contrast, 1.2)).toBe('1.20');
        expect(formatOptionValue('minVisibleZoom', direction, 7)).toBe('7');
    });

    it('writes an angle in degrees', () => {
        expect(formatOptionValue('illuminationDirection', direction, 314.6)).toBe('315°');
    });

    it('names the ends of the track with the range, trailing zeros dropped', () => {
        expect(optionCaptions('contrast', contrast)).toEqual({ left: '0', right: '1' });
        expect(optionCaptions('zoomLevelBias', bias)).toEqual({ left: '0', right: '5' });
        expect(optionCaptions('illuminationDirection', direction)).toEqual({ left: '0°', right: '359°' });
        expect(optionCaptions('heightScale', { min: 0.5, max: 2.25, step: 0.01, default: 1 })).toEqual({ left: '0.5', right: '2.25' });
    });
});
