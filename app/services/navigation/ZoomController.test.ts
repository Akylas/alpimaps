import { beforeEach, describe, expect, it, vi } from 'vitest';

// webpack DefinePlugin global
vi.stubGlobal('DEV_LOG', false);
vi.mock('@nativescript/core', () => ({ ApplicationSettings: { getNumber: (key: string, fallback: number) => fallback, getBoolean: (key: string, fallback: boolean) => fallback } }));
vi.mock('~/helpers/formatter', () => ({ UNITS: {}, convertDurationSeconds: () => '', convertValueToUnit: () => [0, ''], formatDuration: () => '', formatValue: () => '' }));
vi.mock('~/helpers/geolib', () => ({ getRhumbLineBearing: () => 0 }));
vi.mock('~/models/Item', () => ({ RoutingAction: {} }));

const camera = { zoom: () => 15, screenToMap: (x: number) => [5 + x * 0.00001, 45] };
const map = { size: () => ({ width: 400, height: 800 }), camera: () => camera };
vi.mock('~/mapModules/MapModule', () => ({ getMapContext: () => ({ getMap: () => map }) }));
vi.mock('~/stores/navigationStore', async () => {
    const { writable } = await import('svelte/store');
    return {
        navigationAutoZoom: writable(true),
        navigationLocation: writable({ lat: 45, lon: 5 }),
        navigationZoomLookAhead: writable(10),
        navigationZoomDenseManeuverDistance: writable(50),
        navigationZoomManeuverVisibleDistance: writable(200),
        navigationZoomMinLookAhead: writable(100),
        navigationZoomMaxLookAhead: writable(1000),
        navigationZoomManeuverFrameRatio: writable(0.5),
        navigationZoomFactor: writable(1),
        navigationZoomMin: writable(10),
        navigationZoomMax: writable(20)
    };
});

const { navigationAutoZoom, navigationZoomMax, navigationZoomMin } = (await import('~/stores/navigationStore')) as any;
const { ZoomController } = await import('./ZoomController');

const progress = { onPathIndex: 0, distanceToNextInstruction: 300, distanceToFollowingInstruction: 500 } as any;
let userLocationModule: { navigationZoom: number; userFollow: boolean };
let zoom: InstanceType<typeof ZoomController>;

// the zoom is clamped to what the settings allow, so the target is the one the test sets
const setTarget = (target: number) => {
    navigationZoomMin.set(target);
    navigationZoomMax.set(target);
};

beforeEach(() => {
    userLocationModule = { navigationZoom: 0, userFollow: true };
    navigationAutoZoom.set(true);
    setTarget(17);
    zoom = new ZoomController(() => ({ speed: 5, positions: [], bearing: 0, tuning: { distance: 1, slowSpeed: 0.7, longStretch: 1000 }, profile: 'pedestrian', userLocationModule: userLocationModule as any }));
});

describe('ZoomController.update', () => {
    it('does nothing when auto zoom is off', () => {
        navigationAutoZoom.set(false);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(0);
    });

    it('zooms in at once', () => {
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
    });

    it('does not move for a change smaller than a quarter of a level', () => {
        zoom.update(progress);
        setTarget(17.2);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
    });

    it('zooms out only after three fixes asked for it, so the view does not pop out at each turn', () => {
        zoom.update(progress);
        setTarget(14);
        zoom.update(progress);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(14);
    });

    it('starts the wait over when a fix does not ask for a zoom out', () => {
        zoom.update(progress);
        setTarget(14);
        zoom.update(progress);
        zoom.update(progress);
        setTarget(17);
        zoom.update(progress);
        setTarget(14);
        zoom.update(progress);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
    });

    it('starts the wait over on reset and resetHold', () => {
        zoom.update(progress);
        setTarget(14);
        zoom.update(progress);
        zoom.update(progress);
        zoom.resetHold();
        zoom.update(progress);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
        zoom.reset();
        // the zoom applied is forgotten: the one of the map (15) is the reference again
        userLocationModule.navigationZoom = 0;
        setTarget(17);
        zoom.update(progress);
        expect(userLocationModule.navigationZoom).toBe(17);
    });
});
