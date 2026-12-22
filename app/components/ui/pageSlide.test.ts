import { describe, expect, it } from 'vitest';
import { incomingSlide, outgoingSlide, shouldGoBack, slideProgress } from './pageSlide';

describe('pageSlide', () => {
    it('the page that comes in starts off screen to the right and ends in place', () => {
        expect(incomingSlide(0, 390)).toEqual({ translateX: 390, opacity: 0.4 });
        expect(incomingSlide(1, 390)).toEqual({ translateX: 0, opacity: 1 });
    });

    it('the page below leaves to the left and fades while the other comes in', () => {
        expect(outgoingSlide(0, 390)).toEqual({ translateX: 0, opacity: 1 });
        expect(outgoingSlide(1, 390)).toEqual({ translateX: -390, opacity: 0 });
        const progress = 0.45;
        expect(incomingSlide(progress, 390).translateX).toBeCloseTo(214.5);
        expect(outgoingSlide(progress, 390).translateX).toBeCloseTo(-175.5);
    });

    it('the progress follows a finger dragging the top page to the right', () => {
        expect(slideProgress(0, 390)).toBe(1);
        expect(slideProgress(195, 390)).toBe(0.5);
        expect(slideProgress(-20, 390)).toBe(1);
        expect(slideProgress(900, 390)).toBe(0);
    });

    it('goes back past half the width, or with a quick flick to the right', () => {
        expect(shouldGoBack(200, 0, 390)).toBe(true);
        expect(shouldGoBack(100, 0, 390)).toBe(false);
        expect(shouldGoBack(60, 900, 390)).toBe(true);
        expect(shouldGoBack(60, -900, 390)).toBe(false);
        expect(shouldGoBack(250, -900, 390)).toBe(false);
    });
});
