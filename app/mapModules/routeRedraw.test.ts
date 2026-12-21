import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let selectedItem: any;
vi.mock('./MapModule', () => ({ getMapContext: () => ({ getSelectedItem: () => selectedItem }) }));
vi.mock('~/routeFeatures/registry', async () => {
    const { writable: store } = await import('svelte/store');
    return { routeFeatures: store([]), routeFeatureChanges: store(0) };
});
vi.mock('~/stores/navigationStore', async () => {
    const { writable: store } = await import('svelte/store');
    return { navigationItem: store(null) };
});
vi.mock('~/utils/utils', () => ({
    setTimeout: (callback: () => void, delay: number) => globalThis.setTimeout(callback, delay),
    clearTimeout: (timer: unknown) => globalThis.clearTimeout(timer as number)
}));

const { routeFeatureChanges, routeFeatures } = (await import('~/routeFeatures/registry')) as any;
const { navigationItem } = (await import('~/stores/navigationStore')) as any;
const { ROUTE_FEATURE_REFRESH_DELAY, watchSelectedRouteRedraw } = await import('./routeRedraw');

const route = { id: 1, route: {} };
const place = { id: 2 };
let redraw: ReturnType<typeof vi.fn<(selected: unknown) => void>>;
let stop: () => void;

beforeEach(() => {
    vi.useFakeTimers();
    selectedItem = route;
    redraw = vi.fn<(selected: unknown) => void>();
    stop = watchSelectedRouteRedraw(redraw);
});
afterEach(() => {
    stop();
    vi.useRealTimers();
});

describe('watchSelectedRouteRedraw', () => {
    it('draws nothing when it starts, the stores announce their value on subscription', () => {
        vi.advanceTimersByTime(1000);
        expect(redraw).not.toHaveBeenCalled();
    });

    it('draws the selected route again when a feature is switched on or off, but not another item', () => {
        routeFeatures.set([{}]);
        expect(redraw).toHaveBeenCalledWith(route);
        redraw.mockClear();
        selectedItem = place;
        routeFeatures.set([]);
        expect(redraw).not.toHaveBeenCalled();
    });

    it('waits for the changes of a feature to stop, then draws once', () => {
        routeFeatureChanges.set(1);
        vi.advanceTimersByTime(ROUTE_FEATURE_REFRESH_DELAY - 1);
        routeFeatureChanges.set(2);
        vi.advanceTimersByTime(ROUTE_FEATURE_REFRESH_DELAY - 1);
        expect(redraw).not.toHaveBeenCalled();
        vi.advanceTimersByTime(1);
        expect(redraw).toHaveBeenCalledTimes(1);
        expect(redraw).toHaveBeenCalledWith(route);
    });

    it('draws again when a route is followed or left, with nothing selected too', () => {
        selectedItem = undefined;
        navigationItem.set(route);
        expect(redraw).toHaveBeenCalledWith(undefined);
    });

    it('stops everything, a change still waiting included', () => {
        routeFeatureChanges.set(1);
        stop();
        routeFeatures.set([{}]);
        navigationItem.set(null);
        vi.advanceTimersByTime(1000);
        expect(redraw).not.toHaveBeenCalled();
    });
});
