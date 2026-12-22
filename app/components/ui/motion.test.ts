import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const theme = vi.hoisted(() => ({ eink: false }));
vi.mock('~/helpers/theme', () => ({
    get isEInk() {
        return theme.eink;
    }
}));
vi.mock('@nativescript/core', () => ({ Utils: {} }));

import { reducedMotion } from './motion';

describe('reducedMotion', () => {
    beforeEach(() => {
        vi.stubGlobal('__IOS__', false);
        vi.stubGlobal('android', { animation: { ValueAnimator: { areAnimatorsEnabled: () => true } } });
    });
    afterEach(() => {
        theme.eink = false;
        vi.unstubAllGlobals();
    });

    it('is off when the system animates and the screen is not e-ink', () => {
        expect(reducedMotion()).toBe(false);
    });

    it('is on when the system animations are off', () => {
        vi.stubGlobal('android', { animation: { ValueAnimator: { areAnimatorsEnabled: () => false } } });
        expect(reducedMotion()).toBe(true);
    });

    it('is on on an e-ink screen, whatever the system says', () => {
        theme.eink = true;
        expect(reducedMotion()).toBe(true);
    });
});
