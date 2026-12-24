import { describe, expect, it } from 'vitest';
import type { Loop } from '~/features/loops/loopRequest';
import { loopScore, scoreColor, scoreHue, withAlpha } from '~/features/loops/loopScore';

const loop = (extra: Partial<Loop> = {}): Loop => ({ rank: 1, positions: [], lengthKm: 8, timeSeconds: 3000, lengthError: 0, overlap: 0, gain: 0, loss: 0, crossings: 0, ...extra });

describe('loopScore', () => {
    it('is 100 for a loop of the length asked that goes over no way twice', () => {
        expect(loopScore(loop(), { gainTarget: 0 })).toBe(100);
    });

    it('drops as the length is further from the one asked, on either side', () => {
        const near = loopScore(loop({ lengthError: 0.05 }), { gainTarget: 0 });
        const far = loopScore(loop({ lengthError: -0.25 }), { gainTarget: 0 });
        expect(near).toBeLessThan(100);
        expect(far).toBeLessThan(near);
    });

    it('drops as more of the loop is walked twice', () => {
        expect(loopScore(loop({ overlap: 0.3 }), { gainTarget: 0 })).toBeLessThan(loopScore(loop({ overlap: 0.1 }), { gainTarget: 0 }));
    });

    it('counts the climb only when one was asked', () => {
        expect(loopScore(loop({ gain: 0 }), { gainTarget: 0 })).toBe(100);
        expect(loopScore(loop({ gain: 100 }), { gainTarget: 500 })).toBeLessThan(loopScore(loop({ gain: 480 }), { gainTarget: 500 }));
    });

    it('never leaves 0 to 100', () => {
        const worst = loopScore(loop({ lengthError: 2, overlap: 1, gain: 5000 }), { gainTarget: 100 });
        expect(worst).toBeGreaterThanOrEqual(0);
        expect(loopScore(loop(), { gainTarget: 0 })).toBeLessThanOrEqual(100);
    });
});

describe('scoreHue', () => {
    it('goes from red for a bad loop to green for a good one', () => {
        expect(scoreHue(0)).toBe(0);
        expect(scoreHue(100)).toBe(120);
        expect(scoreHue(50)).toBe(60);
    });
});

describe('scoreColor', () => {
    it('is the hex of the hue of the score, red then green', () => {
        expect(scoreColor(0)).toMatch(/^#[0-9a-f]{6}$/);
        const red = scoreColor(0);
        const green = scoreColor(100);
        expect(red).not.toBe(green);
        // red: the red channel leads. green: the green one does
        expect(parseInt(red.slice(1, 3), 16)).toBeGreaterThan(parseInt(red.slice(3, 5), 16));
        expect(parseInt(green.slice(3, 5), 16)).toBeGreaterThan(parseInt(green.slice(1, 3), 16));
    });
});

describe('withAlpha', () => {
    it('turns a hex colour into the rgba of it', () => {
        expect(withAlpha('#ff8000', 0.5)).toBe('rgba(255,128,0,0.5)');
    });
});
