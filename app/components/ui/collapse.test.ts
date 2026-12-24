import { describe, expect, it } from 'vitest';
import { collapseFrame } from './collapse';

describe('collapseFrame', () => {
    it('opening grows from nothing to the whole height, fading in', () => {
        expect(collapseFrame(0, 80, true)).toEqual({ height: 0, opacity: 0 });
        expect(collapseFrame(1, 80, true)).toEqual({ height: 80, opacity: 1 });
    });
    it('closing shrinks from the whole height to nothing, fading out', () => {
        expect(collapseFrame(0, 80, false)).toEqual({ height: 80, opacity: 1 });
        expect(collapseFrame(1, 80, false)).toEqual({ height: 0, opacity: 0 });
    });
    it('opening is fast at first and slows on arrival; closing is slow at first and speeds up', () => {
        expect(collapseFrame(0.5, 100, true).height).toBeGreaterThan(50);
        expect(collapseFrame(0.5, 100, false).height).toBeGreaterThan(50);
        expect(collapseFrame(0.1, 100, true).height).toBeGreaterThan(10);
        expect(collapseFrame(0.1, 100, false).height).toBeGreaterThan(90);
    });
    it('stays within the height whatever the progress', () => {
        expect(collapseFrame(-1, 80, true).height).toBe(0);
        expect(collapseFrame(2, 80, true).height).toBe(80);
    });
});
