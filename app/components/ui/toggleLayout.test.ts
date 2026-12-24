import { describe, expect, it } from 'vitest';
import { toggleLayout } from './toggleLayout';

describe('toggleLayout', () => {
    it('up to four tiles share one row', () => {
        expect(toggleLayout(1)).toEqual({ rows: 1, columns: 1 });
        expect(toggleLayout(3)).toEqual({ rows: 1, columns: 3 });
        expect(toggleLayout(4)).toEqual({ rows: 1, columns: 4 });
    });

    it('more wrap into balanced rows', () => {
        expect(toggleLayout(5)).toEqual({ rows: 2, columns: 3 });
        expect(toggleLayout(6)).toEqual({ rows: 2, columns: 3 });
        expect(toggleLayout(7)).toEqual({ rows: 2, columns: 4 });
        expect(toggleLayout(8)).toEqual({ rows: 2, columns: 4 });
        expect(toggleLayout(9)).toEqual({ rows: 3, columns: 3 });
    });

    it('small tiles (the title beside the icon) share a row three at most', () => {
        expect(toggleLayout(3, 3)).toEqual({ rows: 1, columns: 3 });
        expect(toggleLayout(4, 3)).toEqual({ rows: 2, columns: 2 });
        expect(toggleLayout(5, 3)).toEqual({ rows: 2, columns: 3 });
        expect(toggleLayout(7, 3)).toEqual({ rows: 3, columns: 3 });
    });

    it('a fixed number of columns keeps the tile width when the last row is short', () => {
        expect(toggleLayout(3, 4, 4)).toEqual({ rows: 1, columns: 4 });
        expect(toggleLayout(4, 4, 4)).toEqual({ rows: 1, columns: 4 });
        expect(toggleLayout(5, 4, 4)).toEqual({ rows: 2, columns: 4 });
        expect(toggleLayout(0, 4, 4)).toEqual({ rows: 0, columns: 0 });
    });

    it('has no row for no tile', () => {
        expect(toggleLayout(0)).toEqual({ rows: 0, columns: 0 });
    });
});
