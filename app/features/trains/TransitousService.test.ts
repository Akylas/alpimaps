import { afterEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
    vi.stubGlobal('__APP_ID__', 'test');
    vi.stubGlobal('__APP_VERSION__', '0');
});
vi.mock('@nativescript/core', () => ({ knownFolders: {}, path: {} }));
vi.mock('~/utils/massif', () => ({ massifIcon: () => '', massifIconFontFamily: '' }));
vi.mock('~/services/NetworkService', () => ({ maxAgeMonth: 0, networkService: {} }));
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
