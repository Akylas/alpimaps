import { describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({
    Color: class {
        alpha = 255;
        constructor(private base: string) {}
        setAlpha(alpha: number) {
            this.alpha = alpha;
            return this;
        }
        get hex() {
            return `${this.base}@${this.alpha}`;
        }
    }
}));
vi.mock('~/helpers/formatter', () => ({
    convertDurationSeconds: (seconds: number) => `${seconds}s`,
    convertElevation: (meters: number) => `${meters}m`,
    formatDistance: (meters: number) => `${meters}d`
}));

const { boostFillAlpha, bubbleLines, clampStretch, colouredFillAlpha, elevationExtent, fillColouring, highlightSpans, laneTop, markIndexAt, markLanes } = await import('./chartLogic');

describe('clampStretch', () => {
    it('keeps a stretch inside the data', () => {
        expect(clampStretch({ fromIndex: -4, toIndex: 99 }, 10)).toEqual({ from: 0, to: 9 });
    });
    it('never ends a stretch before it starts', () => {
        expect(clampStretch({ fromIndex: 6, toIndex: 2 }, 10)).toEqual({ from: 6, to: 6 });
    });
});

describe('elevationExtent', () => {
    const data = [10, 40, 25, 60, 5].map((a, index) => ({ d: index * 100, a }));
    it('reads the stretch, both ends in', () => {
        expect(elevationExtent(data, 1, 3)).toEqual({ min: 25, max: 60 });
    });
    it('stops at the data', () => {
        expect(elevationExtent(data, -3, 99)).toEqual({ min: 5, max: 60 });
    });
    it('is inverted when the stretch holds nothing, for the caller to tell', () => {
        const { max, min } = elevationExtent(data, 7, 9);
        expect(min > max).toBe(true);
    });
});

describe('attention marks', () => {
    const marks = [
        { from: 0, to: 500, kind: 'steep' as const, color: 'red' },
        { from: 300, to: 800, kind: 'fast' as const, color: 'blue' },
        { from: 400, to: 600, kind: 'steep' as const, color: 'red' }
    ];
    it('gives each kind a row, in the order of appearance', () => {
        expect(markLanes(marks)).toEqual(['steep', 'fast']);
    });
    it('lifts each row by its height less the overlap', () => {
        expect(laneTop(0)).toBe(0);
        expect(laneTop(1)).toBe(2.5);
    });
    it('ignores a tap that is not on the foot of the plot', () => {
        expect(markIndexAt(marks, 350, 40, 0, 100)).toBe(-1);
        expect(markIndexAt(marks, 350, undefined, 0, 100)).toBe(-1);
        expect(markIndexAt([], 350, 100, 0, 100)).toBe(-1);
    });
    it('picks the row the finger is nearest to, where marks overlap', () => {
        // the steep row is at the plot's foot (1.5 under its edge), the fast one 2.5 lower
        expect(markIndexAt(marks, 350, 101.4, 0, 100)).toBe(0);
        expect(markIndexAt(marks, 350, 104, 0, 100)).toBe(1);
    });
    it('finds none where no mark stretches', () => {
        expect(markIndexAt(marks, 900, 101, 0, 100)).toBe(-1);
    });
});

describe('fillColouring', () => {
    const data = [0, 0, 2, 2, 14, 14].map((g, index) => ({ d: index * 10, a: 0, g }));
    it('gives a route of one kind its end, to run between', () => {
        const { stops } = fillColouring([{ d: 0, color: 'a' }], data);
        expect(stops).toEqual([
            { d: 0, color: 'a' },
            { d: 5, color: 'a' }
        ]);
    });
    it('shades each stretch from its grade, and a lens from its own shade', () => {
        const { shades } = fillColouring(
            [
                { d: 0, color: 'a' },
                { d: 2, color: 'b', shade: 200 },
                { d: 4, color: 'c' }
            ],
            data
        );
        // the flat stretch has no shade at all, the steep end the darker grade's
        expect(shades[0]).toBe('');
        expect(shades[1]).toBe('#000000@200');
        expect(shades[2]).toBe('#000000@140');
    });
    it('does not read past the profile when a lens runs longer than it', () => {
        const { shades } = fillColouring(
            [
                { d: 0, color: 'a' },
                { d: 4, color: 'b' },
                { d: 9, color: 'c' }
            ],
            data
        );
        expect(shades).toHaveLength(3);
        expect(shades[2]).toBe('');
    });
    it('has nothing to colour without stops', () => {
        expect(fillColouring(null, data)).toEqual({ stops: null, shades: [] });
    });
});

describe('colouredFillAlpha', () => {
    it('keeps the default on e-ink', () => {
        expect(colouredFillAlpha(true, true, true)).toBe(85);
    });
    it('washes the grades, and a lens that has its own colours, more', () => {
        expect(colouredFillAlpha(false, false, false)).toBe(95);
        expect(colouredFillAlpha(false, true, false)).toBe(150);
    });
    it('steps back for what a lens lays over it', () => {
        expect(colouredFillAlpha(false, false, true)).toBe(36);
    });
    it('follows the color boost', () => {
        expect(colouredFillAlpha(false, false, false, 2)).toBe(190);
        expect(colouredFillAlpha(true, false, false, 2)).toBe(85);
    });
});

describe('boostFillAlpha', () => {
    it('leaves the fill alone when the boost does not ask for more', () => {
        expect(boostFillAlpha(85, 1)).toBe(85);
        expect(boostFillAlpha(85, 0.5)).toBe(85);
    });
    it('deepens the fill for a washed out screen, up to opaque', () => {
        expect(boostFillAlpha(85, 2)).toBe(170);
        expect(boostFillAlpha(150, 3)).toBe(255);
    });
});

describe('bubbleLines', () => {
    it('says the point, then the note of the lens', () => {
        expect(bubbleLines({ d: 1200, a: 840, g: 7.6 }, 'steep')).toEqual(['1200d · 840m · 8 %', 'steep']);
    });
    it('is one line without a note', () => {
        expect(bubbleLines({ d: 0, a: undefined })).toEqual(['0d · 0m · 0 %']);
    });
});

describe('highlightSpans', () => {
    const style = { iconFont: 'mdi', iconColor: 'red' };
    const point = { d: 100, a: 840.4, g: 3.26, dp: 20, dm: 5 };
    it('leads with the way to the end, then the point', () => {
        const spans = highlightSpans(point, { remainingDistance: 900, remainingTime: NaN, dplus: 20, dmin: 5 }, style);
        expect(spans.map(({ text }) => text)).toEqual(['mdi-arrow-expand-right', '900d  ', 'mdi-triangle-outline', '840m  ', 'mdi-angle-acute', '3.3% ']);
    });
    it('puts the time first, and the climb and descent left after them', () => {
        const spans = highlightSpans(point, { remainingDistance: 900, remainingTime: 60, dplus: 120, dmin: -35 }, style);
        const texts = spans.map(({ text }) => text);
        expect(texts.slice(0, 2)).toEqual(['mdi-timer-outline', '60s  ']);
        expect(texts.slice(-4)).toEqual(['mdi-arrow-top-right', '100m ', 'mdi-arrow-bottom-right', '40m ']);
    });
    it('says nothing of a climb or descent that is all behind', () => {
        const spans = highlightSpans(point, { remainingDistance: 900, remainingTime: NaN, dplus: 20, dmin: 5 }, style);
        expect(spans.some(({ text }) => text.startsWith('mdi-arrow-top') || text.startsWith('mdi-arrow-bottom'))).toBe(false);
    });
});
