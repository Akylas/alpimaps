import { NoNetworkError, TimeoutError } from '@akylas/nativescript-app-utils/error';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    vi.stubGlobal('__APP_ID__', 'test');
    vi.stubGlobal('__APP_VERSION__', '0');
});
vi.mock('@nativescript/core', () => ({ knownFolders: { temp: () => ({ path: '/temp' }) }, path: { join: (...parts: string[]) => parts.join('/') } }));
vi.mock('~/utils/massif', () => ({ massifIcon: () => '', massifIconFontFamily: '' }));
const request = vi.hoisted(() => vi.fn());
const network = vi.hoisted(() => ({ connected: true, forcedOffline: false }));
vi.mock('@akylas/nativescript-app-utils/error', () => ({ NoNetworkError: class NoNetworkError extends Error {}, TimeoutError: class TimeoutError extends Error {} }));
vi.mock('~/services/networkCache', () => ({ getNetworkCacheMaxAge: () => 5184000 }));
vi.mock('~/services/NetworkService', () => ({ networkService: { request, get connected() { return network.connected; }, get forcedOffline() { return network.forcedOffline; } } }));
vi.mock('~/features/trains/SncfRealtimeService', () => ({ addSncfRealtime: (stopTimes) => Promise.resolve(stopTimes) }));

import { type TransitousStop, type TransitousStopTime, transitousService } from '~/features/trains/TransitousService';

const FUTURE = Date.now() + 10 * 60 * 1000;

function stopTime(tripId: string, number: string, minutesFromNow: number, extra: Partial<TransitousStopTime> = {}) {
    const time = new Date(FUTURE + minutesFromNow * 60 * 1000).toISOString();
    return {
        tripId,
        displayName: `TER ${number}`,
        tripShortName: number,
        headsign: 'Valence Ville',
        place: { stopId: 'x', departure: time, scheduledDeparture: time },
        realTime: false,
        ...extra
    } as TransitousStopTime;
}

const STOPS = [{ id: 'sncf' }, { id: 'zou' }, { id: 'zou-express' }] as TransitousStop[];

afterEach(() => vi.restoreAllMocks());

describe('getStationTimes', () => {
    it('lists a train once when several feeds of the same station carry it', async () => {
        vi.spyOn(transitousService, 'getStopTimes').mockImplementation(async (stopId) => [stopTime(`${stopId}:17540`, '17540', 0), stopTime(`${stopId}:17598`, '17598', 10)]);
        const times = await transitousService.getStationTimes(STOPS);
        expect(times.map((item) => item.tripShortName)).toEqual(['17540', '17598']);
    });

    it('keeps the copy that has real time', async () => {
        vi.spyOn(transitousService, 'getStopTimes').mockImplementation(async (stopId) => [stopTime(`${stopId}:17540`, '17540', 0, { realTime: stopId === 'zou' })]);
        const [item] = await transitousService.getStationTimes(STOPS);
        expect(item.tripId).toBe('zou:17540');
    });

    it('keeps two trains with the same number at other times', async () => {
        vi.spyOn(transitousService, 'getStopTimes').mockImplementation(async () => [stopTime('a', '17540', 0), stopTime('b', '17540', 120)]);
        expect(await transitousService.getStationTimes([STOPS[0]])).toHaveLength(2);
    });
});

describe('getRouteShapes', () => {
    it('asks for a file, not a JSON answer: iOS parses a JSON request into an object it cannot save', async () => {
        request.mockResolvedValue('/temp/lines.json');
        await transitousService.getRouteShapes({ min: { lat: 1, lon: 2 }, max: { lat: 3, lon: 4 } });
        const [params] = request.mock.calls[0];
        expect(params.toFile).toMatch(/^\/temp\/transit_lines_/);
        expect(params.headers['Content-Type']).toBe('application/octet-stream');
    });
});

describe('getRouteShapes and the network', () => {
    const cell = { min: { lat: 45.12, lon: 5.7 }, max: { lat: 45.2, lon: 5.8 } };

    beforeEach(() => {
        request.mockReset();
        network.connected = true;
        network.forcedOffline = false;
    });

    it('asks the same url for the same cell, the one the disk cache has the answer of', async () => {
        request.mockResolvedValue('/temp/lines.json');
        await transitousService.getRouteShapes(cell);
        await transitousService.getRouteShapes({ min: { ...cell.min }, max: { ...cell.max } });
        const [first, second] = request.mock.calls.map(([params]) => params.queryParams);
        expect(first).toEqual({ zoom: 15, min: '45.12,5.7', max: '45.2,5.8' });
        expect(second).toEqual(first);
    });

    it('asks the network, and the lifetime of the network cache setting that keeps the answer, while online', async () => {
        request.mockResolvedValue('/temp/lines.json');
        await transitousService.getRouteShapes(cell);
        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0][0].cachePolicy).toBeUndefined();
        expect(request.mock.calls[0][0].forceCacheMaxAge).toBe(5184000);
        expect(request.mock.calls[0][0].headers['Cache-Control']).toBeUndefined();
    });

    it('reads the cache alone when the app is set offline, without trying the network', async () => {
        network.forcedOffline = true;
        request.mockResolvedValue('/temp/lines.json');
        expect(await transitousService.getRouteShapes(cell)).toBe('/temp/lines.json');
        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0][0].cachePolicy).toBe('offlineCache');
    });

    it('asks the network even when the system says there is none: that word is wrong at times', async () => {
        network.connected = false;
        request.mockResolvedValue('/temp/lines.json');
        await transitousService.getRouteShapes(cell);
        expect(request).toHaveBeenCalledTimes(1);
        expect(request.mock.calls[0][0].cachePolicy).toBeUndefined();
    });

    it('says there is no network when iOS fails natively and the cache has nothing', async () => {
        request.mockRejectedValue(Object.assign(new Error('The Internet connection appears to be offline'), { statusCode: -1 }));
        await expect(transitousService.getRouteShapes(cell)).rejects.toBeInstanceOf(NoNetworkError);
    });

    it('falls back to the cache when the network fails', async () => {
        request.mockRejectedValueOnce(new Error('unknown host')).mockResolvedValueOnce('/temp/cached.json');
        expect(await transitousService.getRouteShapes(cell)).toBe('/temp/cached.json');
        expect(request.mock.calls[1][0].cachePolicy).toBe('offlineCache');
    });

    it('says there is no network when the cache has not the cell either', async () => {
        network.forcedOffline = true;
        request.mockRejectedValue(new Error('504 Unsatisfiable Request (only-if-cached)'));
        await expect(transitousService.getRouteShapes(cell)).rejects.toBeInstanceOf(NoNetworkError);
    });

    it('says there is no network when the request timed out and the cache has nothing', async () => {
        request.mockRejectedValue(new TimeoutError({}));
        await expect(transitousService.getRouteShapes(cell)).rejects.toBeInstanceOf(NoNetworkError);
    });

    it('lets the error of the server through when the network was there and the cache has nothing', async () => {
        request.mockRejectedValue(new Error('500'));
        await expect(transitousService.getRouteShapes(cell)).rejects.toThrow('500');
    });
});

describe('the answers of the boards and the trips without a network', () => {
    beforeEach(() => {
        request.mockReset();
        network.connected = true;
        network.forcedOffline = false;
    });

    it('serves a trip from the cache, however old, when the network fails', async () => {
        request.mockRejectedValueOnce(new TimeoutError({})).mockResolvedValueOnce({ legs: [{ tripId: 'a' }] });
        expect(await transitousService.getTrip('a')).toEqual({ tripId: 'a' });
        expect(request.mock.calls[1][0].cachePolicy).toBe('offlineCache');
        // the queries of the second try are the same as the first one's
        expect(request.mock.calls[1][0].queryParams).toEqual({ tripId: 'a' });
    });

    it('reads the cache alone for the times of a stop when the app is set offline', async () => {
        network.forcedOffline = true;
        request.mockRejectedValue(new Error('504 Unsatisfiable Request (only-if-cached)'));
        await expect(transitousService.getStopTimes('stop')).rejects.toBeInstanceOf(NoNetworkError);
        expect(request).toHaveBeenCalledTimes(1);
    });
});
