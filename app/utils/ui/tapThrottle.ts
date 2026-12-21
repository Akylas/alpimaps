import { type EventData, View } from '@nativescript/core';

export const TAP_THROTTLE_MS = 450;
const THROTTLED_EVENTS = new Set(['tap', 'itemTap']);

type Listener = (data: EventData) => void;

/** Leading edge: a call passes unless another one passed less than `windowMs` ago. */
export function createThrottle(windowMs = TAP_THROTTLE_MS, now: () => number = Date.now) {
    let lastPassed = Number.NEGATIVE_INFINITY;
    return () => {
        const time = now();
        // a clock that went back must not block taps until it catches up
        if (time >= lastPassed && time - lastPassed < windowMs) {
            return false;
        }
        lastPassed = time;
        return true;
    };
}

/**
 * Every `tap` listener of a view runs once per window: a quick double tap no longer pushes a page twice. One throttle
 * per view and listener, so taps on different views never wait for each other. A view that is meant to be tapped in a
 * row (a stepper) sets `allowRepeatTaps`.
 */
export function installTapThrottle(viewPrototype: Pick<View, 'addEventListener' | 'removeEventListener'> = View.prototype, now: () => number = Date.now) {
    const originalAdd = viewPrototype.addEventListener;
    const originalRemove = viewPrototype.removeEventListener;
    const wrappers = new WeakMap<View, Map<Listener, Listener>>();

    viewPrototype.addEventListener = function (this: View, eventName: string, callback: Listener, thisArg?: unknown, once?: boolean): void {
        if (!THROTTLED_EVENTS.has(eventName) || typeof callback !== 'function') {
            return originalAdd.call(this, eventName, callback, thisArg, once);
        }
        let byCallback = wrappers.get(this);
        if (!byCallback) {
            byCallback = new Map();
            wrappers.set(this, byCallback);
        }
        let wrapper = byCallback.get(callback);
        if (!wrapper) {
            const pass = createThrottle(TAP_THROTTLE_MS, now);
            const view = this;
            wrapper = function (this: unknown, data: EventData) {
                if ('allowRepeatTaps' in view && view.allowRepeatTaps) {
                    return callback.call(this, data);
                }
                return pass() ? callback.call(this, data) : undefined;
            };
            byCallback.set(callback, wrapper);
        }
        return originalAdd.call(this, eventName, wrapper, thisArg, once);
    };

    viewPrototype.removeEventListener = function (this: View, eventName: string, callback?: Listener, thisArg?: unknown): void {
        const wrapper = THROTTLED_EVENTS.has(eventName) && callback ? wrappers.get(this)?.get(callback) : undefined;
        return originalRemove.call(this, eventName, wrapper ?? callback, thisArg);
    };
}
