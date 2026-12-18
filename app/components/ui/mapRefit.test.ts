import { describe, expect, it, vi } from 'vitest';
import { refitOnceDrawn } from './mapRefit';

describe('refitOnceDrawn', () => {
    it('fits on the frame drawn after the one that may have been in flight at the layout, not at the layout', () => {
        const fit = vi.fn();
        const refit = refitOnceDrawn(fit);
        refit.onLayout();
        expect(fit).not.toHaveBeenCalled();
        refit.onIdle();
        expect(fit).not.toHaveBeenCalled();
        refit.onIdle();
        expect(fit).toHaveBeenCalledTimes(1);
    });
    it('fits once per layout', () => {
        const fit = vi.fn();
        const refit = refitOnceDrawn(fit);
        refit.onLayout();
        refit.onIdle();
        refit.onIdle();
        refit.onIdle();
        refit.onIdle();
        expect(fit).toHaveBeenCalledTimes(1);
        refit.onLayout();
        refit.onIdle();
        refit.onIdle();
        expect(fit).toHaveBeenCalledTimes(2);
    });
    it('does not fit on frames drawn with no layout before them', () => {
        const fit = vi.fn();
        const refit = refitOnceDrawn(fit);
        refit.onIdle();
        refit.onIdle();
        expect(fit).not.toHaveBeenCalled();
    });
    it('a layout again before the frames starts the wait again, and still fits once', () => {
        const fit = vi.fn();
        const refit = refitOnceDrawn(fit);
        refit.onLayout();
        refit.onIdle();
        refit.onLayout();
        refit.onIdle();
        expect(fit).not.toHaveBeenCalled();
        refit.onIdle();
        expect(fit).toHaveBeenCalledTimes(1);
    });
});
