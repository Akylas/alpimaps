import { describe, expect, it } from 'vitest';
import { fromSliderValue, sliderScale, toSliderValue } from './sliderScale';

const contrast = sliderScale({ min: 0, max: 1, step: 0.01 });
const bias = sliderScale({ min: 0, max: 5, step: 0.05 });
const direction = sliderScale({ min: 0, max: 359, step: 1 });

describe('the whole steps of the native slider', () => {
    it('scales a fractional step into whole ones', () => {
        expect(contrast).toMatchObject({ factor: 100, min: 0, max: 100, step: 1, decimals: 2 });
        expect(bias).toMatchObject({ factor: 20, min: 0, max: 100, step: 1, decimals: 2 });
        expect(direction).toMatchObject({ factor: 1, min: 0, max: 359, step: 1, decimals: 0 });
    });

    it('takes a hundred steps of the range when there is no step', () => {
        expect(sliderScale({ min: 0, max: 2 })).toMatchObject({ factor: 50, min: 0, max: 100, step: 1 });
        expect(sliderScale({ min: 0, max: 2, step: 0 }).factor).toBe(50);
    });

    it('keeps a step of a whole value or more as it is', () => {
        expect(sliderScale({ min: 10, max: 200, step: 5 })).toMatchObject({ factor: 1, min: 10, max: 200, step: 5 });
    });
});

describe('the value of the native slider', () => {
    it('snaps a value on the grid and keeps it in the range', () => {
        expect(toSliderValue(contrast, 0.5)).toBe(50);
        expect(toSliderValue(bias, 1.2)).toBe(24);
        expect(toSliderValue(direction, 143)).toBe(143);
        expect(toSliderValue(direction, 143.4)).toBe(143);
        expect(toSliderValue(sliderScale({ min: 10, max: 200, step: 5 }), 52)).toBe(50);
        expect(toSliderValue(contrast, 3)).toBe(100);
        expect(toSliderValue(contrast, -1)).toBe(0);
    });

    it('comes back to the value, without float noise', () => {
        expect(fromSliderValue(contrast, 57)).toBe(0.57);
        expect(fromSliderValue(bias, 24)).toBe(1.2);
        expect(fromSliderValue(bias, 23)).toBe(1.15);
        expect(fromSliderValue(direction, 143)).toBe(143);
    });
});
