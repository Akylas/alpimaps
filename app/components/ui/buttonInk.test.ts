import { describe, expect, it } from 'vitest';
import { buttonInk } from './buttonInk';

const palette = { colorPrimary: '#2457F5', colorOnPrimary: '#FFFFFF', colorOnErrorContainer: '#410002' };

describe('buttonInk', () => {
    it('writes a filled button in the colour made for its fill', () => {
        expect(buttonInk('filled', palette)).toBe('#FFFFFF');
    });

    it('writes the glass kinds in the accent, so they read on the glass', () => {
        expect(buttonInk('tonal', palette)).toBe('#2457F5');
        expect(buttonInk('outline', palette)).toBe('#2457F5');
        expect(buttonInk('text', palette)).toBe('#2457F5');
    });

    it('writes a danger button in the colour of its container', () => {
        expect(buttonInk('danger', palette)).toBe('#410002');
    });

    it('follows the palette: the same kind in dark is another colour', () => {
        expect(buttonInk('filled', { ...palette, colorOnPrimary: '#07112E' })).toBe('#07112E');
    });
});
