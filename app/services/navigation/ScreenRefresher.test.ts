import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// webpack DefinePlugin globals
vi.stubGlobal('DEV_LOG', false);
vi.stubGlobal('__ANDROID__', true);
vi.mock('@nativescript/core', () => ({ ApplicationSettings: { getNumber: (key: string, fallback: number) => fallback, getBoolean: (key: string, fallback: boolean) => fallback } }));
vi.mock('~/helpers/formatter', () => ({ UNITS: {}, convertDurationSeconds: () => '', convertValueToUnit: () => [0, ''], formatDuration: () => '', formatValue: () => '' }));
vi.mock('~/helpers/geolib', () => ({ getRhumbLineBearing: () => 0 }));
vi.mock('~/models/Item', () => ({ RoutingAction: { ENTER_ROUNDABOUT: 1, STAY_ON_ROUNDABOUT: 2, LEAVE_ROUNDABOUT: 3, UTURN: 4, FINISH: 5, TURN_RIGHT: 6 } }));
const requestScreenRefresh = vi.fn((..._args: unknown[]) => true);
vi.mock('~/utils/screen', () => ({ requestScreenRefresh: (...args: unknown[]) => requestScreenRefresh(...args) }));
vi.mock('~/stores/navigationStore', async () => {
    const { writable } = await import('svelte/store');
    return {
        navigationManeuverWakeDistance: writable(200),
        navigationBearingRefreshAngle: writable(30),
        navigationSpeedDropWake: writable(true),
        navigationSpeedDropWakeRatio: writable(0.5),
        navigationScreenRefreshInterval: writable(60),
        navigationTurnRefreshAngle: writable(45),
        navigationManeuverRefreshDistance: writable(50),
        navigationTurnRefreshDelay: writable(10)
    };
});

const { ScreenRefresher } = await import('./ScreenRefresher');
const { RoutingAction } = await import('~/models/Item');

const METERS = 0.00001;
const fixAt = (meters: number) => ({ lat: 45 + meters * METERS, lon: 5 }) as any;
const maneuver = (index: number, distance: number, instruction: Record<string, unknown> = { a: RoutingAction.TURN_RIGHT, angle: 90 }) => ({ instruction, instructionIndex: index, distanceToNextInstruction: distance }) as any;

const geoHandler = {} as any;
let context: { geoHandler: any; appInBackground: boolean; bearing: number; speeds: number[] };
let refresher: InstanceType<typeof ScreenRefresher>;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    requestScreenRefresh.mockClear();
    requestScreenRefresh.mockReturnValue(true);
    context = { geoHandler, appInBackground: true, bearing: 0, speeds: [] };
    refresher = new ScreenRefresher(() => context);
    refresher.reset();
});
afterEach(() => {
    vi.useRealTimers();
});

describe('ScreenRefresher.check', () => {
    it('does nothing while the app is in the foreground, the screen is on', () => {
        context.appInBackground = false;
        refresher.check(maneuver(1, 100), 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
    });

    it('wakes the screen once for a maneuver coming within the wake distance, not at every fix', () => {
        refresher.check(maneuver(1, 400), 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
        refresher.check(maneuver(1, 150), 5, fixAt(250));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        refresher.check(maneuver(1, 100), 5, fixAt(300));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        refresher.check(maneuver(2, 100), 5, fixAt(350));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(2);
    });

    it('does not announce a stale distance', () => {
        refresher.check({ ...maneuver(1, 100), stale: true }, 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
    });

    it('waits until the user is past a turn to refresh for it, as the map has to show the new heading', () => {
        refresher.check(maneuver(1, 100), 5, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        // the maneuver is behind: the fix it went behind us on only starts the measure
        refresher.check(maneuver(2, 300), 5, fixAt(110));
        refresher.check(maneuver(2, 280), 5, fixAt(130));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        refresher.check(maneuver(2, 250), 5, fixAt(165));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(2);
        // owed once only
        refresher.check(maneuver(2, 400), 5, fixAt(210));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(2);
    });

    it('does not wake for a maneuver that is already on top of the user, but refreshes past it', () => {
        refresher.check(maneuver(1, 10), 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
        refresher.check(maneuver(2, 300), 5, fixAt(5));
        vi.advanceTimersByTime(11_000);
        refresher.check(maneuver(2, 290), 5, fixAt(15));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
    });

    it('owes no refresh past a gentle turn, the heading does not change', () => {
        refresher.check(maneuver(1, 100, { a: RoutingAction.TURN_RIGHT, angle: 10 }), 5, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        refresher.check(maneuver(2, 300), 5, fixAt(110));
        refresher.check(maneuver(2, 250), 5, fixAt(200));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
    });

    it('refreshes when the heading changed enough since the last refresh', () => {
        refresher.refresh('test');
        requestScreenRefresh.mockClear();
        context.bearing = 20;
        refresher.check(maneuver(1, 1000), 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
        context.bearing = 40;
        refresher.check(maneuver(1, 1000), 5, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
    });

    it('refreshes on a speed drop, at most once in a while', () => {
        context.speeds = [6, 6, 6, 6, 6];
        refresher.check(maneuver(1, 1000), 2, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        refresher.check(maneuver(1, 1000), 2, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(21_000);
        refresher.check(maneuver(1, 1000), 2, fixAt(0));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(2);
    });

    it('ignores a speed drop of someone who is crawling anyway', () => {
        context.speeds = [1.5, 1.5, 1.5, 1.5, 1.5];
        refresher.check(maneuver(1, 1000), 0.2, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
    });

    it('refreshes now and then on a long straight', () => {
        refresher.check(maneuver(1, 1000), 5, fixAt(0));
        expect(requestScreenRefresh).not.toHaveBeenCalled();
        vi.advanceTimersByTime(60_000);
        refresher.check(maneuver(1, 900), 5, fixAt(300));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
        // stamped: not again at the next fix
        refresher.check(maneuver(1, 890), 5, fixAt(310));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(1);
    });

    it('does not stamp a refresh that was throttled, so the next fix asks again', () => {
        requestScreenRefresh.mockReturnValue(false);
        vi.advanceTimersByTime(60_000);
        refresher.check(maneuver(1, 1000), 5, fixAt(0));
        refresher.check(maneuver(1, 990), 5, fixAt(10));
        expect(requestScreenRefresh).toHaveBeenCalledTimes(2);
    });
});
