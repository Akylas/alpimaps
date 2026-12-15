import { describe, expect, it } from 'vitest';
import { classes, rowPosition } from './classes';

describe('classes', () => {
    it('joins what is set', () => {
        expect(classes('ui-btn', 'tonal', 'small')).toBe('ui-btn tonal small');
    });
    it('drops what is not a class', () => {
        expect(classes('ui-btn', false, null, undefined, '', 'selected')).toBe('ui-btn selected');
    });
    it('is empty with nothing', () => {
        expect(classes(null, false)).toBe('');
    });
});

describe('rowPosition', () => {
    it('is only for a single row', () => {
        expect(rowPosition(0, 1)).toBe('only');
    });
    it('marks the ends and the middle', () => {
        expect(rowPosition(0, 3)).toBe('first');
        expect(rowPosition(1, 3)).toBe('middle');
        expect(rowPosition(2, 3)).toBe('last');
    });
});
