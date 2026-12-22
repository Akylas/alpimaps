import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SLIDE_DURATION, barTarget, quickReturn, scrollPosition } from './quickReturn';

const HEIGHT = 50;

describe('barTarget', () => {
    it('is gone when the list scrolls down', () => {
        expect(barTarget(0, 5, false, HEIGHT)).toBe(-HEIGHT);
    });
    it('is shown when the list scrolls up', () => {
        expect(barTarget(-HEIGHT, -5, false, HEIGHT)).toBe(0);
    });
    it('is shown at the top of the list', () => {
        expect(barTarget(-HEIGHT, 5, true, HEIGHT)).toBe(0);
    });
    it('stays where it is on a scroll that did not move', () => {
        expect(barTarget(-HEIGHT, 0, false, HEIGHT)).toBe(-HEIGHT);
        expect(barTarget(0, 0, false, HEIGHT)).toBe(0);
    });
    it('stays while it may not hide yet', () => {
        expect(barTarget(0, 5, false, HEIGHT, false)).toBe(0);
    });
    it('is shown on a scroll up even if it may not hide yet', () => {
        expect(barTarget(-HEIGHT, -5, false, HEIGHT, false)).toBe(0);
    });
});

describe('scrollPosition', () => {
    it('is the offset', () => {
        expect(scrollPosition(300, 1000)).toBe(300);
    });
    it('leaves out the bounce past the top and past the end of the list', () => {
        expect(scrollPosition(-20, 1000)).toBe(0);
        expect(scrollPosition(230, 200)).toBe(200);
    });
    it('is the top on a list that fits', () => {
        expect(scrollPosition(40, 0)).toBe(0);
    });
});

describe('quickReturn', () => {
    let listeners: Record<string, (event: any) => void>;
    let bar: { visibility: string; animate: ReturnType<typeof vi.fn>; cancelAllAnimations: ReturnType<typeof vi.fn> };
    let finish: () => void;

    const scroll = (offset: number, dy: number, scrollSize = 1000) => listeners.scroll({ scrollOffset: offset, scrollSize, dy });
    const slidesTo = () => bar.animate.mock.calls.map(([options]) => options.translate.y);

    function mount(android: boolean, extra: { hideAfter?: number | (() => number); height?: number | (() => number); onTop?: (atTop: boolean) => void; onSlide?: (translation: number, duration: number) => void; hideWhenGone?: boolean } = {}) {
        vi.stubGlobal('__ANDROID__', android);
        listeners = {};
        const node = {
            addEventListener: (name: string, listener: (event: any) => void) => (listeners[name] = listener),
            removeEventListener: (name: string) => delete listeners[name]
        };
        return quickReturn(node as any, { bar: () => bar as any, height: HEIGHT, ...extra });
    }

    beforeEach(() => {
        bar = {
            visibility: 'visible',
            animate: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))),
            cancelAllAnimations: vi.fn()
        };
    });
    afterEach(() => vi.unstubAllGlobals());

    describe('on android, where the list tells the pixels it scrolled', () => {
        it('slides the bar away on a scroll down and back on a scroll up', () => {
            mount(true);
            scroll(10, 40);
            scroll(20, 40);
            scroll(10, -40);
            expect(slidesTo()).toEqual([-HEIGHT, 0]);
        });
        it('does not trust the offset the list tells, which jumps', () => {
            mount(true);
            scroll(500, 20);
            scroll(100, 20);
            expect(slidesTo()).toEqual([-HEIGHT]);
        });
        it('slides the bar back at the top of the list', () => {
            mount(true);
            scroll(100, 200);
            scroll(0, 200);
            expect(slidesTo()).toEqual([-HEIGHT, 0]);
        });
    });

    describe('on ios, where the list tells its offset', () => {
        it('slides the bar with the way the offset goes', () => {
            mount(false);
            scroll(0, 0);
            scroll(30, 0);
            scroll(10, 0);
            expect(slidesTo()).toEqual([-HEIGHT, 0]);
        });
        it('is not moved by the bounce past the top', () => {
            mount(false);
            scroll(0, 0);
            scroll(-20, 0);
            scroll(0, 0);
            expect(slidesTo()).toEqual([]);
        });
        it('is not moved by the bounce past the end', () => {
            mount(false);
            scroll(1000, 0);
            scroll(1030, 0);
            scroll(1000, 0);
            expect(slidesTo()).toEqual([]);
        });
    });

    it('keeps the bar until the list has scrolled past `hideAfter`, so no gap shows where it was', () => {
        mount(true, { hideAfter: 40 });
        scroll(10, 10);
        scroll(30, 20);
        expect(slidesTo()).toEqual([]);
        scroll(45, 15);
        expect(slidesTo()).toEqual([-HEIGHT]);
    });

    it('takes `hideAfter` from a function, the bar height is known once laid out', () => {
        let after = 100;
        mount(false, { hideAfter: () => after });
        scroll(0, 0);
        scroll(60, 0);
        expect(slidesTo()).toEqual([]);
        after = 50;
        scroll(70, 0);
        expect(slidesTo()).toEqual([-HEIGHT]);
    });

    it('slides once for a scroll that goes on the same way', () => {
        mount(true);
        scroll(10, 5);
        scroll(20, 5);
        scroll(30, 5);
        expect(bar.animate).toHaveBeenCalledTimes(1);
    });

    it('takes over a slide that is running', () => {
        mount(true);
        scroll(10, 5);
        scroll(5, -5);
        expect(bar.cancelAllAnimations).toHaveBeenCalledTimes(2);
        expect(slidesTo()).toEqual([-HEIGHT, 0]);
    });

    it('hides the bar view once gone, so it does not show over the grabber', async () => {
        mount(true);
        scroll(10, 5);
        expect(bar.visibility).toBe('visible');
        finish();
        await Promise.resolve();
        expect(bar.visibility).toBe('hidden');
    });

    it('shows the bar view again before it slides back', async () => {
        mount(true);
        scroll(10, 5);
        finish();
        await Promise.resolve();
        expect(bar.visibility).toBe('hidden');
        scroll(5, -5);
        expect(bar.visibility).toBe('visible');
    });

    it('asks the height of the bar when it slides: it is known once laid out', () => {
        let height = 10;
        mount(true, { height: () => height });
        height = 80;
        scroll(10, 5);
        expect(slidesTo()).toEqual([-80]);
    });

    it('tells when the list leaves and comes back to its top, once each', () => {
        const onTop = vi.fn();
        mount(true, { onTop });
        scroll(0, 0);
        scroll(10, 10);
        scroll(20, 10);
        scroll(0, -20);
        expect(onTop.mock.calls).toEqual([[true], [false], [true]]);
    });

    it('tells where the bar goes and how long it takes, for what slides with it', () => {
        const onSlide = vi.fn();
        mount(true, { onSlide });
        scroll(10, 5);
        scroll(5, -5);
        expect(onSlide.mock.calls).toEqual([
            [-HEIGHT, SLIDE_DURATION],
            [0, SLIDE_DURATION]
        ]);
    });

    it('leaves the view visible once gone when it carries more than the bar', async () => {
        mount(true, { hideWhenGone: false });
        scroll(10, 5);
        finish();
        await Promise.resolve();
        expect(bar.visibility).toBe('visible');
    });

    it('stops listening when destroyed', () => {
        const action = mount(true);
        action.destroy();
        expect(listeners).toEqual({});
    });
});
