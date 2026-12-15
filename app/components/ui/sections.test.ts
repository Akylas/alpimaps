import { describe, expect, it } from 'vitest';
import { sheetRowClass, withPositions } from './sections';

const header = (title: string) => ({ type: 'sectionheader', title });
const row = (id: string) => ({ type: 'switch', id });

describe('withPositions', () => {
    it('gives every row its place in the section it is in', () => {
        const result = withPositions([header('A'), row('1'), row('2'), row('3'), header('B'), row('4')]);
        expect(result.map((item) => item['position'])).toEqual([undefined, 'first', 'middle', 'last', undefined, 'only']);
    });

    it('treats rows before the first header as a section', () => {
        const result = withPositions([row('1'), row('2')]);
        expect(result.map((item) => item['position'])).toEqual(['first', 'last']);
    });

    it('leaves the items it is given alone', () => {
        const items = [row('1')];
        withPositions(items);
        expect(items[0]).not.toHaveProperty('position');
    });
});

describe('sheetRowClass', () => {
    it('is the card part of a row, or nothing for an item that is not one', () => {
        expect(sheetRowClass('first')).toBe('ui-sheet-row first');
        expect(sheetRowClass(undefined)).toBeNull();
    });
});
