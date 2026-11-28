import { afterEach, describe, expect, it, vi } from 'vitest';
import { combineFocusInsets, focusInsets, focusOffsetOf, getFocusInsets, onFocusInsetsChanged, setFocusInset, viewportOf } from './focusInsets';

const none = { top: 0, bottom: 0, left: 0, right: 0 };
// the app's chrome: widget band under the status bar, side margins
const chrome = { top: 47 + 90, bottom: 0, left: 40, right: 40 };
const phone = { width: 390, height: 844 };

afterEach(() => {
    for (const source of ['safeArea', 'directions', 'itemSheet', 'navigationSheet', 'recordingBar', 'custom']) {
        setFocusInset(source, null);
    }
});

describe('combineFocusInsets', () => {
    it('is zero without sources', () => {
        expect(combineFocusInsets([])).toEqual(none);
    });

    it('takes the max per edge, never the sum', () => {
        expect(combineFocusInsets([{ top: 47, bottom: 34 }, { top: 337 }, { bottom: 234, left: 100 }])).toEqual({ top: 337, bottom: 234, left: 100, right: 0 });
    });
});

describe('focusOffsetOf', () => {
    it('moves the focus up above a bottom sheet', () => {
        expect(focusOffsetOf({ ...none, bottom: 200 })).toEqual({ x: 0, y: 100 });
    });

    it('moves the focus right of a landscape column, which is a negative x', () => {
        expect(focusOffsetOf({ ...none, left: 120 })).toEqual({ x: -60, y: 0 });
    });

    it('cancels a symmetric safe area', () => {
        expect(focusOffsetOf({ top: 20, bottom: 20, left: 10, right: 10 })).toEqual({ x: 0, y: 0 });
    });

    it('accounts for a panel at the top', () => {
        expect(focusOffsetOf({ ...none, top: 100, bottom: 40 })).toEqual({ x: 0, y: -30 });
    });
});

describe('viewportOf', () => {
    it('is the screen minus chrome when nothing is registered', () => {
        expect(viewportOf(phone, none, chrome)).toEqual({ left: 40, top: 137, width: 310, height: 707 });
    });

    it('puts the bottom of the viewport above a sheet', () => {
        expect(viewportOf(phone, { ...none, bottom: 234 }, chrome)).toEqual({ left: 40, top: 137, width: 310, height: 473 });
    });

    it('uses the panel bottom as the top, not the panel on top of the chrome band', () => {
        // the old formula was 47 + 90 + 337 = 474
        expect(viewportOf(phone, { ...none, top: 337 }, chrome).top).toBe(337);
    });

    it('keeps a strip lower than the chrome band out of the way', () => {
        expect(viewportOf(phone, { ...none, top: 93 }, chrome).top).toBe(137);
    });

    it('lets a left inset widen the side margin', () => {
        expect(viewportOf(phone, { ...none, left: 120 }, chrome)).toMatchObject({ left: 120, width: 230 });
    });
});

describe('registry', () => {
    it('combines the registered sources and drops a removed one', () => {
        setFocusInset('safeArea', { top: 47, bottom: 34 });
        setFocusInset('directions', { top: 337 });
        setFocusInset('itemSheet', { bottom: 234 });
        expect(getFocusInsets()).toEqual({ top: 337, bottom: 234, left: 0, right: 0 });
        setFocusInset('directions', null);
        expect(getFocusInsets()).toEqual({ top: 47, bottom: 234, left: 0, right: 0 });
    });

    it('replaces a source rather than accumulating it', () => {
        setFocusInset('custom', { bottom: 100 });
        setFocusInset('custom', { bottom: 50 });
        expect(getFocusInsets().bottom).toBe(50);
    });

    it('notifies on changes only', () => {
        const callback = vi.fn();
        const unsubscribe = onFocusInsetsChanged(callback);
        expect(callback).not.toHaveBeenCalled();
        setFocusInset('custom', { bottom: 100 });
        setFocusInset('custom', { bottom: 100 });
        expect(callback).toHaveBeenCalledTimes(1);
        expect(callback).toHaveBeenCalledWith({ top: 0, bottom: 100, left: 0, right: 0 });
        unsubscribe();
        setFocusInset('custom', { bottom: 10 });
        expect(callback).toHaveBeenCalledTimes(1);
    });

    it('exposes a store', () => {
        const seen: number[] = [];
        const unsubscribe = focusInsets.subscribe((insets) => seen.push(insets.top));
        setFocusInset('custom', { top: 5 });
        unsubscribe();
        expect(seen).toEqual([0, 5]);
    });
});
