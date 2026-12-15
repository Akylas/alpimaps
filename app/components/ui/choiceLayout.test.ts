import { describe, expect, it } from 'vitest';
import { choiceLayout } from './choiceLayout';

describe('choiceLayout', () => {
    it('gives the chosen one a wider share and fills the width', () => {
        const items = choiceLayout(4, 0, 340, 2, 2.6);
        expect(items[0].w).toBeCloseTo(items[1].w * 2.6);
        const last = items[3];
        expect(last.x + last.w).toBeCloseTo(340);
    });

    it('lays the items one after the other with the gap between', () => {
        const items = choiceLayout(3, 1, 300, 4, 2);
        expect(items[0].x).toBe(0);
        expect(items[1].x).toBeCloseTo(items[0].w + 4);
        expect(items[2].x).toBeCloseTo(items[1].x + items[1].w + 4);
    });

    it('moves the wide share with the choice', () => {
        const first = choiceLayout(4, 0, 340, 2, 2.6);
        const third = choiceLayout(4, 2, 340, 2, 2.6);
        expect(third[2].w).toBeCloseTo(first[0].w);
        expect(third[0].w).toBeCloseTo(first[1].w);
    });

    it('has nothing to lay out without items or width', () => {
        expect(choiceLayout(0, 0, 300)).toEqual([]);
        expect(choiceLayout(3, 0, 0).every((item) => item.w === 0)).toBe(true);
    });
});
