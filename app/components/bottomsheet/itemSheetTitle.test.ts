import { describe, expect, it } from 'vitest';
import { countLines, fitTitle } from './itemSheetTitle';

// every character is as wide as half its font size, spaces included
const measure = (text: string, size: number) => text.length * size * 0.5;
const options = { maxSize: 20, minSize: 10 };

describe('countLines', () => {
    it('is one line when the text fits', () => {
        expect(countLines('one two', 100, 10, measure)).toBe(1);
    });

    it('breaks at the words', () => {
        // 20 chars per line at size 10
        expect(countLines('aaaaaaaaaa bbbbbbbbbb cccccccccc', 110, 10, measure)).toBe(2);
    });

    it('breaks a word wider than a line', () => {
        expect(countLines('a'.repeat(50), 100, 10, measure)).toBe(3);
    });

    it('is one line for an empty text', () => {
        expect(countLines('', 100, 10, measure)).toBe(1);
    });
});

describe('fitTitle', () => {
    it('keeps the biggest size on one line when it fits', () => {
        // 20 chars at size 20 = 200
        expect(fitTitle('a'.repeat(20), 200, measure, options)).toEqual({ fontSize: 20, lines: 1 });
    });

    it('shrinks to stay on one line before it takes a second', () => {
        // 24 chars: 240 at size 20, 120 at size 10, fits one line from size 16 (192)
        expect(fitTitle('a'.repeat(24), 200, measure, options)).toEqual({ fontSize: 16, lines: 1 });
    });

    it('takes two lines at the biggest size when no size fits one', () => {
        // two words of 15: 150 each at size 20, side by side they need 232 even at size 15
        const text = 'aaaaaaaaaaaaaaa bbbbbbbbbbbbbbb';
        expect(fitTitle(text, 160, measure, { maxSize: 20, minSize: 15 })).toEqual({ fontSize: 20, lines: 2 });
    });

    it('shrinks until two lines are enough', () => {
        // 3 words of 10: three lines at 20 (200 wide holds one word + space), two from size 14 (words 70, line 140)
        const text = 'aaaaaaaaaa bbbbbbbbbb cccccccccc';
        const { fontSize, lines } = fitTitle(text, 150, measure, options);
        expect(lines).toBe(2);
        expect(countLines(text, 150, fontSize, measure)).toBe(2);
        expect(countLines(text, 150, fontSize + 1, measure)).toBe(3);
    });

    it('ends on two lines at the smallest size when the text is too long, the label shows the ellipsis', () => {
        expect(fitTitle('word '.repeat(60), 200, measure, options)).toEqual({ fontSize: 10, lines: 2 });
    });
});
