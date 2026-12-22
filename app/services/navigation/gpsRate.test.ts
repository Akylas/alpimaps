import { describe, expect, it } from 'vitest';
import { backgroundUpdateInterval, navigationWatchOptions } from './gpsRate';

const progress = (distanceToNextInstruction: number, extra: Record<string, unknown> = {}) => ({ onPathIndex: 0, distanceToNextInstruction, ...extra }) as any;

describe('backgroundUpdateInterval', () => {
    const base = { interval: 5000, speed: 5, wakeDistance: 200 };

    it('keeps the rate of the user near the next maneuver', () => {
        // 250 m at 5 m/s: 50 s, under the minute
        expect(backgroundUpdateInterval({ ...base, progress: progress(250) })).toBe(5000);
        expect(backgroundUpdateInterval({ ...base, progress: progress(150), speed: 0.1 })).toBe(5000);
    });

    it('slows down by 4, up to 20 s, when the next maneuver is over a minute and out of wake distance away', () => {
        expect(backgroundUpdateInterval({ ...base, progress: progress(1000) })).toBe(20000);
        expect(backgroundUpdateInterval({ ...base, interval: 2000, progress: progress(1000) })).toBe(8000);
    });

    it('is never faster than the user asked for', () => {
        expect(backgroundUpdateInterval({ ...base, interval: 30000, progress: progress(1000) })).toBe(30000);
    });

    it('takes a speed under 1 m/s for 1', () => {
        expect(backgroundUpdateInterval({ ...base, speed: 0, progress: progress(100) })).toBe(5000);
        expect(backgroundUpdateInterval({ ...base, speed: 0, progress: progress(300), wakeDistance: 100 })).toBe(20000);
    });

    it('leaves the rate alone without a rate, a fresh progress or a distance', () => {
        expect(backgroundUpdateInterval({ ...base, interval: 0, progress: progress(1000) })).toBe(0);
        expect(backgroundUpdateInterval({ ...base, progress: null })).toBe(5000);
        expect(backgroundUpdateInterval({ ...base, progress: progress(1000, { stale: true }) })).toBe(5000);
        expect(backgroundUpdateInterval({ ...base, progress: progress(0) })).toBe(5000);
    });
});

describe('navigationWatchOptions', () => {
    const base = { paused: false, autoPaused: false, appInBackground: false, updateDistance: 0, backgroundInterval: () => 7000 };

    it('lowers the rate of a pause, much more when the user asked for it', () => {
        expect(navigationWatchOptions({ ...base, paused: true, autoPaused: true, updateDistance: 5 })).toEqual({ minimumUpdateTime: 10000, updateDistance: 5 });
        expect(navigationWatchOptions({ ...base, paused: true, updateDistance: 5 })).toEqual({ minimumUpdateTime: 60000, updateDistance: 5 });
    });

    it('raises the rate in the background', () => {
        expect(navigationWatchOptions({ ...base, appInBackground: true, updateDistance: 5 })).toEqual({ minimumUpdateTime: 7000, updateDistance: 5 });
    });

    it('only filters by distance in the foreground, and asks for nothing without a filter', () => {
        expect(navigationWatchOptions({ ...base, updateDistance: 5 })).toEqual({ updateDistance: 5 });
        expect(navigationWatchOptions(base)).toBeNull();
    });

    it('does not compute the background rate when it is not needed', () => {
        let computed = 0;
        navigationWatchOptions({ ...base, backgroundInterval: () => ++computed });
        navigationWatchOptions({ ...base, paused: true, backgroundInterval: () => ++computed });
        expect(computed).toBe(0);
    });
});
