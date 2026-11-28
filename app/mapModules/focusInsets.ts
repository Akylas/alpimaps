import { type Readable, get, writable } from 'svelte/store';

/** DIP from each screen edge to the edge of the free map area, safe area included. */
export interface FocusInsets {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

/** An open string: a feature registers under its own key. */
export type FocusInsetSource = 'safeArea' | 'directions' | 'itemSheet' | 'navigationSheet' | 'recordingBar' | (string & {});

const NO_INSETS: FocusInsets = { top: 0, bottom: 0, left: 0, right: 0 };

export function combineFocusInsets(sources: Iterable<Partial<FocusInsets>>): FocusInsets {
    const result = { ...NO_INSETS };
    for (const source of sources) {
        result.top = Math.max(result.top, source.top ?? 0);
        result.bottom = Math.max(result.bottom, source.bottom ?? 0);
        result.left = Math.max(result.left, source.left ?? 0);
        result.right = Math.max(result.right, source.right ?? 0);
    }
    return result;
}

/** The free area's centre relative to the screen's. A positive y moves the focus up, a positive x left. */
export function focusOffsetOf(insets: FocusInsets) {
    return { x: (insets.right - insets.left) / 2, y: (insets.bottom - insets.top) / 2 };
}

/** The rectangle fits go to: the insets, but never closer to an edge than `minimums`. */
export function viewportOf(size: { width: number; height: number }, insets: FocusInsets, minimums: FocusInsets) {
    const left = Math.max(insets.left, minimums.left);
    const top = Math.max(insets.top, minimums.top);
    const right = Math.max(insets.right, minimums.right);
    const bottom = Math.max(insets.bottom, minimums.bottom);
    return { left, top, width: size.width - left - right, height: size.height - top - bottom };
}

const sources = new Map<FocusInsetSource, Partial<FocusInsets>>();
const store = writable<FocusInsets>(NO_INSETS);

/** Per-edge max over every registered source. */
export const focusInsets: Readable<FocusInsets> = { subscribe: store.subscribe };

export function getFocusInsets() {
    return get(store);
}

/** `null` removes the source. Register the resting value of a state when it is decided, not per frame. */
export function setFocusInset(source: FocusInsetSource, insets: Partial<FocusInsets> | null) {
    if (insets) {
        sources.set(source, insets);
    } else {
        sources.delete(source);
    }
    const combined = combineFocusInsets(sources.values());
    const current = get(store);
    if (combined.top !== current.top || combined.bottom !== current.bottom || combined.left !== current.left || combined.right !== current.right) {
        store.set(combined);
    }
}

/** Fires on changes only, not with the current value. Returns the unsubscribe. */
export function onFocusInsetsChanged(callback: (insets: FocusInsets) => void) {
    let initial = true;
    return store.subscribe((insets) => {
        if (initial) {
            initial = false;
            return;
        }
        callback(insets);
    });
}
