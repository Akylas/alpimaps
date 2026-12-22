import { describe, expect, it, vi } from 'vitest';
import { forwardEvents } from './forwardEvents';

const component = { $$: { callbacks: {} as Record<string, ((event: unknown) => void)[]> } };
vi.mock('svelte/internal', () => ({ get_current_component: () => component }));

function fakeView() {
    const listeners = new Map<string, (event: unknown) => void>();
    return {
        listeners,
        addEventListener: (name: string, handler: (event: unknown) => void) => listeners.set(name, handler),
        removeEventListener: (name: string) => listeners.delete(name)
    };
}

describe('forwardEvents', () => {
    it('listens to the view only for the events the parent listens to', () => {
        component.$$.callbacks = { tap: [vi.fn()] };
        const view = fakeView();
        forwardEvents('tap', 'longPress')(view as never);
        expect([...view.listeners.keys()]).toEqual(['tap']);
    });

    it('listens to nothing when the parent listens to nothing', () => {
        component.$$.callbacks = {};
        const view = fakeView();
        forwardEvents('tap', 'longPress')(view as never);
        expect(view.listeners.size).toBe(0);
    });

    it('passes the event to every parent callback, then stops listening on destroy', () => {
        const first = vi.fn();
        const second = vi.fn();
        component.$$.callbacks = { tap: [first, second] };
        const view = fakeView();
        const action = forwardEvents('tap')(view as never);
        const event = { eventName: 'tap' };
        view.listeners.get('tap')(event);
        expect(first).toHaveBeenCalledWith(event);
        expect(second).toHaveBeenCalledWith(event);
        action.destroy();
        expect(view.listeners.size).toBe(0);
    });
});
