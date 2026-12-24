import { describe, expect, it } from 'vitest';
import { lensProfileStyle, lensRanges, lensSegments } from '~/features/loops/loopLens';
import type { RouteProfile, RouteStats } from '~/models/Item';

const positions = Array.from({ length: 10 }, (_, index) => ({ lat: 45 + index / 1000, lon: 5 }));
const palette = { gravel: '#a89070', paved: '#d7d7d7' };

const profile = {
    sections: [
        { startIndex: 0, endIndex: 3, startDistance: 0, endDistance: 300, grade: 2, color: '#00aa00' },
        { startIndex: 3, endIndex: 9, startDistance: 300, endDistance: 900, grade: 9, color: '#aa0000' }
    ],
    ascents: [{ startIndex: 4, endIndex: 8, gain: 40, highestElevation: 500, highestPointIndex: 8 }]
} as unknown as RouteProfile;
const stats = {
    surfaceSegments: [
        { id: 'paved', start: 0, end: 5 },
        { id: 'gravel', start: 5, end: 8 },
        { id: 'mystery', start: 8, end: 9 },
        { id: 'gravel', start: 9, end: 9 }
    ]
} as unknown as RouteStats;

describe('lensSegments', () => {
    it('is nothing without a lens', () => {
        expect(lensSegments('none', positions, { profile, stats }, palette)).toEqual([]);
    });

    it('colours the loop by grade: a segment for each section, in its colour, from its first point to its last', () => {
        const segments = lensSegments('grade', positions, { profile, stats }, palette);
        expect(segments.map((segment) => segment.color)).toEqual(['#00aa00', '#aa0000']);
        expect(segments[0].positions).toEqual(positions.slice(0, 4));
        expect(segments[1].positions).toEqual(positions.slice(3, 10));
    });

    it('colours the loop by surface, a grey for one the palette does not know, and leaves a segment with no length out', () => {
        const segments = lensSegments('surface', positions, { profile, stats }, palette);
        expect(segments.map((segment) => segment.color)).toEqual(['#d7d7d7', '#a89070', '#9aa0a6']);
        expect(segments[0].positions).toHaveLength(6);
    });

    it('marks the climbs only', () => {
        const segments = lensSegments('climbs', positions, { profile, stats }, palette);
        expect(segments).toHaveLength(1);
        expect(segments[0].positions).toEqual(positions.slice(4, 9));
    });

    it('is nothing while the loop is not read from the map yet', () => {
        expect(lensSegments('grade', positions, {}, palette)).toEqual([]);
        expect(lensSegments('surface', positions, {}, palette)).toEqual([]);
    });
});

describe('lensRanges', () => {
    it('gives the pieces of the lens as ranges of the points, for what is drawn along the profile of the loop', () => {
        expect(lensRanges('grade', { profile, stats }, palette)).toEqual([
            { color: '#00aa00', from: 0, to: 3 },
            { color: '#aa0000', from: 3, to: 9 }
        ]);
        expect(lensRanges('climbs', { profile, stats }, palette)).toEqual([{ color: '#e8590c', from: 4, to: 8 }]);
        expect(lensRanges('none', { profile, stats }, palette)).toEqual([]);
    });
});

describe('lensProfileStyle', () => {
    // 10 points a 100 m apart
    const data = Array.from({ length: 10 }, (_, index) => ({ d: index * 100, a: 500 }));
    const withData = { ...profile, data } as unknown as RouteProfile;
    const analysis = { profile: withData, stats };

    it('shows the surfaces under the profile when no lens is asked, and leaves its fill alone', () => {
        const style = lensProfileStyle('none', analysis, palette);
        expect(style.marks.map((mark) => mark.color)).toEqual(['#d7d7d7', '#a89070', '#9aa0a6']);
        expect(style.fill).toBeNull();
        expect(style.grades).toBe(false);
    });

    it('turns the ranges into the meters the chart marks are in', () => {
        const style = lensProfileStyle('climbs', analysis, palette);
        expect(style.marks).toEqual([{ from: 400, to: 800, kind: 'steep', color: '#e8590c' }]);
    });

    it('fills the profile with the colours of the pieces, a neutral one where the lens says nothing, from the first point to the last', () => {
        const { fill } = lensProfileStyle('climbs', analysis, palette);
        expect(fill?.map((stop) => stop.d)).toEqual([0, 4, 8]);
        expect(fill?.[1].color).toBe('#e8590c');
        expect(fill?.[0].color).toBe(fill?.[2].color);
    });

    it('lets the chart colour the profile by grade itself for the grade lens, with the grade colours under it', () => {
        const style = lensProfileStyle('grade', analysis, palette);
        expect(style.grades).toBe(true);
        expect(style.fill).toBeNull();
        expect(style.marks.map((mark) => mark.color)).toEqual(['#00aa00', '#aa0000']);
    });

    it('has no marks while the loop is not read from the map', () => {
        expect(lensProfileStyle('surface', {}, palette)).toEqual({ marks: [], fill: null, grades: false });
    });
});
