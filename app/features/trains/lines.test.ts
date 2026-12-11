import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@nativescript/core', () => ({ Color: class {} }));
const getStopTimesAround = vi.fn();
const getRoutesOfStop = vi.fn();
const getStopTimes = vi.fn();
const getTrip = vi.fn();
vi.mock('~/features/trains/TransitousService', () => ({
    transitousService: {
        getStopTimesAround: (...args) => getStopTimesAround(...args),
        getRoutesOfStop: (...args) => getRoutesOfStop(...args),
        getStopTimes: (...args) => getStopTimes(...args),
        getTrip: (...args) => getTrip(...args)
    }
}));

import { type StopLine, getLineTimesheet, getLinesAtStop, resolveLine, routesToLines } from '~/features/trains/lines';
import type { TransitousRoute, TransitousStopTime } from '~/features/trains/TransitousService';

const position = { lat: 48.85, lon: 2.33 };
const route = (id: string, shortName: string, mode: string, routeColor?: string): TransitousRoute => ({
    routeId: id,
    routeShortName: shortName,
    routeLongName: '',
    mode,
    routeColor,
    routeTextColor: 'ffffff'
});
const departureLine = (id: string): StopLine => ({
    id,
    shortName: id,
    mode: 'BUS',
    color: null,
    textColor: null,
    stopIds: ['stop'],
    position,
    directions: [{ directionId: 0, headsign: 'Nation', tripId: 'trip', departures: [] }]
});

describe('routesToLines', () => {
    it('lists the metros first, then the trams, the buses by their number, and keeps the colours of the feed', () => {
        const lines = routesToLines([route('b58', '58', 'BUS'), route('b6', '6', 'BUS'), route('t3', 'T3', 'TRAM'), route('m4', '4', 'SUBWAY', 'a0006e')], [], position);
        expect(lines.map((line) => line.id)).toEqual(['m4', 't3', 'b6', 'b58']);
        expect(lines[0]).toMatchObject({ shortName: '4', mode: 'SUBWAY', color: '#a0006e', textColor: '#ffffff', directions: [], position });
    });

    it('keeps the line the departures already told, with its directions', () => {
        const known = departureLine('b58');
        const lines = routesToLines([route('b58', '58', 'BUS')], [known], position);
        expect(lines).toEqual([known]);
    });
});

describe('resolveLine', () => {
    beforeEach(() => getStopTimesAround.mockReset());

    it('answers the line as is when it has directions', async () => {
        const line = departureLine('b58');
        expect(await resolveLine(line, position)).toBe(line);
        expect(getStopTimesAround).not.toHaveBeenCalled();
    });

    it('asks the departures of tomorrow morning for a line with none to come, and finds its directions there', async () => {
        const bare = { ...departureLine('b99'), directions: [], stopIds: [] };
        const stopTime = (routeId: string, tripId: string): TransitousStopTime =>
            ({
                routeId,
                tripId,
                headsign: 'Gare',
                mode: 'BUS',
                realTime: false,
                directionId: 1,
                routeShortName: '99',
                place: { name: 'x', stopId: 'stop-2', lat: 48.85, lon: 2.33, departure: '2026-12-12T07:10:00Z' }
            }) as TransitousStopTime;
        getStopTimesAround.mockResolvedValue([stopTime('other', 't0'), stopTime('b99', 't1')]);
        const line = await resolveLine(bare, position);
        expect(line.directions).toMatchObject([{ directionId: 1, headsign: 'Gare', tripId: 't1' }]);
        expect(line.stopIds).toEqual(['stop-2']);
        const { time } = getStopTimesAround.mock.calls[0][1];
        expect(time.getTime()).toBeGreaterThan(Date.now());
        expect(time.getHours()).toBe(8);
    });

    it('finds a line the map drew by the id it has there, which Transitous gives without the name of its feed', async () => {
        const stopTime = (routeId: string): TransitousStopTime =>
            ({
                routeId,
                tripId: `trip-${routeId}`,
                headsign: 'Gare',
                mode: 'TRAM',
                realTime: false,
                routeShortName: 'A',
                place: { name: 'x', stopId: 'stop', lat: 48.85, lon: 2.33 }
            }) as TransitousStopTime;
        getStopTimesAround.mockResolvedValue([stopTime('fr-tag_191'), stopTime('fr-tag_91')]);
        const line = await resolveLine({ ...departureLine('91'), directions: [] }, position);
        expect(line.id).toBe('fr-tag_91');
    });

    it('marks only the stop nearest to where the line was tapped, not every stop of it around', async () => {
        const stopTime = (stopId: string, lat: number): TransitousStopTime =>
            ({ routeId: 'b99', tripId: `trip-${stopId}`, headsign: 'Gare', mode: 'BUS', realTime: false, place: { name: stopId, stopId, lat, lon: 2.33 } }) as TransitousStopTime;
        getStopTimesAround.mockResolvedValue([stopTime('far', 48.8523), stopTime('near', 48.8502)]);
        const line = await resolveLine({ ...departureLine('b99'), directions: [] }, position);
        expect(line.stopIds).toEqual(['near']);
    });

    it('answers nothing when the line does not run tomorrow morning either', async () => {
        getStopTimesAround.mockResolvedValue([]);
        expect(await resolveLine({ ...departureLine('b99'), directions: [] }, position)).toBeNull();
    });
});

describe('getLinesAtStop', () => {
    it('lists the other lines of a stop, metros first, without the one being read', async () => {
        getRoutesOfStop.mockResolvedValue([route('b58', '58', 'BUS'), route('m4', '4', 'SUBWAY', 'a0006e'), route('m10', '10', 'SUBWAY')]);
        const lines = await getLinesAtStop('stop-1', 'm10', position);
        expect(getRoutesOfStop).toHaveBeenCalledWith('stop-1');
        expect(lines.map((line) => line.id)).toEqual(['m4', 'b58']);
        expect(lines[0].color).toBe('#a0006e');
    });

    it('asks for no more than 3 stops at a time, the others wait for a place', async () => {
        getRoutesOfStop.mockReset();
        const resolvers: ((routes: TransitousRoute[]) => void)[] = [];
        getRoutesOfStop.mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
        const answers = ['a', 'b', 'c', 'd', 'e'].map((stopId) => getLinesAtStop(stopId, 'none', position));
        await Promise.resolve();
        expect(getRoutesOfStop).toHaveBeenCalledTimes(3);
        resolvers[0]([]);
        await answers[0];
        expect(getRoutesOfStop).toHaveBeenCalledTimes(4);
        resolvers.slice(1).forEach((resolve) => resolve([]));
        await vi.waitFor(() => expect(getRoutesOfStop).toHaveBeenCalledTimes(5));
        resolvers[4]([]);
        await Promise.all(answers);
    });
});

describe('getLineTimesheet', () => {
    const at = (minutes: number) => new Date(Date.UTC(2026, 11, 12, 10, minutes)).toISOString();
    // the headsign of a mission is a code of its own, and the direction id of a feed is not to be trusted: the end of the trip is
    const stopTime = (routeId: string, tripId: string, destination: string, minutes: number, directionId = 0): TransitousStopTime =>
        ({
            routeId,
            tripId,
            headsign: `mission-${tripId}`,
            tripTo: { name: destination },
            directionId,
            mode: 'RAIL',
            realTime: false,
            place: { name: 'x', stopId: 'stop', lat: 48.85, lon: 2.33, departure: at(minutes) }
        }) as TransitousStopTime;
    const line = (destination: string): StopLine => ({ ...departureLine('A'), stopIds: ['stop'], directions: [{ directionId: 0, headsign: 'mission', destination, tripId: 't', departures: [] }] });

    beforeEach(() => {
        getStopTimes.mockReset();
        getTrip.mockReset();
        getTrip.mockImplementation(async (tripId: string) => ({
            from: { stopId: 'stop', name: 'x', lat: 0, lon: 0, departure: at(0) },
            intermediateStops: [],
            to: { stopId: 'end', name: 'y', lat: 0, lon: 0, arrival: at(5) },
            tripId
        }));
    });

    it('looks further on when a busy stop fills a window with other lines', async () => {
        getStopTimes
            .mockResolvedValue([])
            .mockResolvedValueOnce([stopTime('other', 'o1', 'X', 1), stopTime('other', 'o2', 'X', 2)])
            .mockResolvedValueOnce([stopTime('A', 'a1', 'Gare', 5)]);
        const page = await getLineTimesheet(line('Gare'), 0, new Date(at(0)));
        expect(page.trips.map((trip) => trip.tripId)).toEqual(['a1']);
        expect(getStopTimes.mock.calls[1][1].time.getTime()).toBeGreaterThan(Date.parse(at(2)));
    });

    it('asks only the departures of the mode of the line, the other lines of a busy stop would fill the window', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', 'Gare', 1)]);
        await getLineTimesheet({ ...line('Gare'), mode: 'REGIONAL_RAIL' }, 0, new Date(at(0)));
        expect(getStopTimes.mock.calls[0][1].modes).toEqual(['REGIONAL_RAIL']);
    });

    it('lists the trips to the one end the page is about, a line that forks has many and feeds give them the same direction', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', 'Poissy', 1), stopTime('A', 'a2', 'Boissy', 2), stopTime('A', 'a3', 'Poissy', 3, 1), stopTime('A', 'a4', 'Boissy', 4)]);
        const page = await getLineTimesheet(line('Poissy'), 0, new Date(at(0)));
        expect(page.trips.map((trip) => trip.tripId)).toEqual(['a1', 'a3']);
    });

    it('lists the trips of the direction when none goes to that end', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', 'Poissy', 1), stopTime('A', 'a2', 'Boissy', 2), stopTime('A', 'a3', 'Cergy', 3, 1)]);
        const page = await getLineTimesheet(line('Nowhere'), 0, new Date(at(0)));
        expect(page.trips.map((trip) => trip.tripId)).toEqual(['a1', 'a2']);
    });
});
