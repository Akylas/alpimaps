import { beforeEach, describe, expect, it, vi } from 'vitest';

// a view reduced to what the throttle touches: listeners by name, fired by hand
vi.mock('@nativescript/core', () => {
    class View {
        listeners: Record<string, ((...args: unknown[]) => void)[]> = {};
        addEventListener(name: string, callback: (...args: unknown[]) => void) {
            (this.listeners[name] ??= []).push(callback);
        }
        removeEventListener(name: string, callback?: (...args: unknown[]) => void) {
            this.listeners[name] = callback ? (this.listeners[name] ?? []).filter((entry) => entry !== callback) : [];
        }
        fire(name: string, ...args: unknown[]) {
            (this.listeners[name] ?? []).slice().forEach((callback) => callback.apply(this, args));
        }
    }
    return { View };
});

import { View } from '@nativescript/core';
import { createThrottle, installTapThrottle } from './tapThrottle';

describe('createThrottle', () => {
    it('lets the first call through and blocks the ones inside the window', () => {
        let time = 1000;
        const pass = createThrottle(400, () => time);
        expect(pass()).toBe(true);
        time = 1100;
        expect(pass()).toBe(false);
        time = 1399;
        expect(pass()).toBe(false);
    });

    it('counts the window from the last call let through, not from the blocked ones', () => {
        let time = 0;
        const pass = createThrottle(400, () => time);
        pass();
        time = 300;
        pass();
        time = 450;
        expect(pass()).toBe(true);
    });

    it('lets a call through when the clock went back', () => {
        let time = 5000;
        const pass = createThrottle(400, () => time);
        pass();
        time = 100;
        expect(pass()).toBe(true);
    });
});

describe('installTapThrottle', () => {
    type TestView = View & { fire(name: string, ...args: unknown[]): void; allowRepeatTaps?: boolean };
    let time: number;
    let view: TestView;

    beforeEach(() => {
        time = 0;
        // a subclass per test: the patch lands on its own prototype, not stacked on the mock's
        class TestViewClass extends View {}
        installTapThrottle(TestViewClass.prototype, () => time);
        view = new TestViewClass() as TestView;
    });

    it('runs a tap listener once for a double tap, and again after the window', () => {
        const listener = vi.fn();
        view.addEventListener('tap', listener);
        view.fire('tap');
        time = 120;
        view.fire('tap');
        expect(listener).toHaveBeenCalledTimes(1);
        time = 600;
        view.fire('tap');
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('hands the event and the this of the view on', () => {
        const received: unknown[] = [];
        view.addEventListener('tap', function (this: unknown, event: unknown) {
            received.push(this, event);
        });
        view.fire('tap', 'event');
        expect(received).toEqual([view, 'event']);
    });

    it('throttles each view on its own', () => {
        const other = new (Object.getPrototypeOf(view).constructor)() as TestView;
        const first = vi.fn();
        const second = vi.fn();
        view.addEventListener('tap', first);
        other.addEventListener('tap', second);
        view.fire('tap');
        other.fire('tap');
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);
    });

    it('does not touch the other events', () => {
        const listener = vi.fn();
        view.addEventListener('longPress', listener);
        view.fire('longPress');
        view.fire('longPress');
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('lets a view opt out to be tapped in a row', () => {
        const listener = vi.fn();
        view.allowRepeatTaps = true;
        view.addEventListener('tap', listener);
        view.fire('tap');
        view.fire('tap');
        expect(listener).toHaveBeenCalledTimes(2);
    });

    it('removes the listener it was given', () => {
        const listener = vi.fn();
        view.addEventListener('tap', listener);
        view.removeEventListener('tap', listener);
        view.fire('tap');
        expect(listener).not.toHaveBeenCalled();
    });
});
