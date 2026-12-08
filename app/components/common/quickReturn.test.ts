import { describe, expect, it } from 'vitest';
import { quickReturn, scrollStep } from './quickReturn';

const HEIGHT = 50;
// feeds the deltas one after the other (the list away from the top), the translation after each
const feed = (bar: ReturnType<typeof quickReturn>, deltas: number[]) => deltas.map((delta) => bar.update(delta, false));

describe('quickReturn', () => {
    it('follows the scroll one for one, up to its own height', () => {
        expect(feed(quickReturn(HEIGHT), [20, 30, 10, 40])).toEqual([-20, -50, -50, -50]);
    });
    it('comes back as soon as the list goes back up', () => {
        expect(feed(quickReturn(HEIGHT), [100, -10, -20, -10])).toEqual([-50, -40, -20, -10]);
    });
    it('does not move on a scroll that did not move', () => {
        expect(feed(quickReturn(HEIGHT), [30, 0, 0])).toEqual([-30, -30, -30]);
    });
    it('is shown, and starts over, whenever the list is at the top', () => {
        const bar = quickReturn(HEIGHT);
        feed(bar, [100]);
        expect(bar.update(-100, true)).toBe(0);
        // the scroll counts from the top again
        expect(feed(bar, [20])).toEqual([-20]);
    });
    it('never goes further than the list scrolled from the top', () => {
        const bar = quickReturn(HEIGHT);
        feed(bar, [30]);
        // -30 is past the middle, but the list only moved 30: the room of the bar is not scrolled away yet
        expect(bar.settle()).toBe(0);
        // the bar was put back shown at 30: it follows from there
        expect(bar.update(15, false)).toBe(-15);
    });
    it('settles on the nearest rest position', () => {
        const nearlyShown = quickReturn(HEIGHT);
        feed(nearlyShown, [100, -40]);
        // -10 at 60
        expect(nearlyShown.settle()).toBe(0);
        const nearlyGone = quickReturn(HEIGHT);
        feed(nearlyGone, [100, -20]);
        // -30 at 80
        expect(nearlyGone.settle()).toBe(-HEIGHT);
    });
    it('goes on from the rest position it settled on', () => {
        const bar = quickReturn(HEIGHT);
        feed(bar, [100, -40]);
        bar.settle();
        expect(bar.update(10, false)).toBe(-10);
    });
    it('goes on from where the bar was held', () => {
        const bar = quickReturn(HEIGHT);
        feed(bar, [100]);
        // a snap interrupted by a new scroll: the bar is where the animation left it
        bar.hold(-20);
        expect(bar.update(10, false)).toBe(-30);
    });
    it('forgets the scroll on reset', () => {
        const bar = quickReturn(HEIGHT);
        feed(bar, [100]);
        bar.reset();
        expect(bar.update(10, false)).toBe(-10);
        expect(bar.update(-10, false)).toBe(0);
    });
});

describe('scrollStep', () => {
    it('is no move on the first offset it sees', () => {
        expect(scrollStep(undefined, 300, 1000)).toEqual({ delta: 0, position: 300 });
    });
    it('is the move between two offsets', () => {
        expect(scrollStep(300, 310, 1000)).toEqual({ delta: 10, position: 310 });
        expect(scrollStep(310, 295, 1000)).toEqual({ delta: -15, position: 295 });
    });
    it('ignores the bounce past the top and past the end of the list', () => {
        expect(scrollStep(5, -20, 1000)).toEqual({ delta: -5, position: 0 });
        expect(scrollStep(0, -10, 1000)).toEqual({ delta: 0, position: 0 });
        expect(scrollStep(200, 230, 200)).toEqual({ delta: 0, position: 200 });
        expect(scrollStep(200, 215, 200)).toEqual({ delta: 0, position: 200 });
    });
    it('has no move on a list that fits', () => {
        expect(scrollStep(0, 40, 0)).toEqual({ delta: 0, position: 0 });
    });
});
