import { describe, expect, it } from 'vitest';
import { labelBoxes, pickLabelBox, touchesDisc } from './compassLabel';

describe('labelBoxes', () => {
    it('puts the preferred side first and keeps the others', () => {
        const boxes = labelBoxes(40, 12, 'left');
        expect(boxes).toHaveLength(4);
        // left of the point: its right edge is short of the point
        expect(boxes[0].right).toBeLessThan(0);
        expect(boxes[0].left).toBeLessThan(-40);
    });
    it('keeps the label below the point under it', () => {
        const [below] = labelBoxes(40, 12, 'below');
        expect(below.top).toBeGreaterThan(0);
        expect(below.left).toBeCloseTo(-22);
        expect(below.right).toBeCloseTo(22);
    });
});

describe('touchesDisc', () => {
    const box = { left: 0, top: 0, right: 40, bottom: 12 };
    it('tells a disc over the box from one next to it', () => {
        expect(touchesDisc(box, { x: 20, y: 6, radius: 3 })).toBe(true);
        expect(touchesDisc(box, { x: 50, y: 6, radius: 3 })).toBe(false);
    });
    it('counts the disc that reaches the box from outside', () => {
        expect(touchesDisc(box, { x: 45, y: 6, radius: 6 })).toBe(true);
    });
    it('does not count a disc in the corner the box leaves empty', () => {
        expect(touchesDisc(box, { x: 46, y: 18, radius: 6 })).toBe(false);
    });
});

describe('pickLabelBox', () => {
    const near = { left: 0, top: 0, right: 40, bottom: 12 };
    const far = { left: 100, top: 0, right: 140, bottom: 12 };
    it('keeps the first side when nothing is in the way', () => {
        expect(pickLabelBox([near, far], [{ x: 200, y: 200, radius: 10 }])).toBe(near);
    });
    it('moves to the next side when a glyph is in the way', () => {
        expect(pickLabelBox([near, far], [{ x: 20, y: 6, radius: 8 }])).toBe(far);
    });
    it('keeps the side that touches the fewest when all of them are in the way', () => {
        const glyphs = [
            { x: 20, y: 6, radius: 8 },
            { x: 30, y: 6, radius: 8 },
            { x: 120, y: 6, radius: 8 }
        ];
        expect(pickLabelBox([near, far], glyphs)).toBe(far);
    });
});
