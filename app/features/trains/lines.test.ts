import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('~/helpers/locale', () => ({ lc: (key: string) => key }));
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

import { type StopDeparture, type StopLine, collectStopTimes, getLineDayAtStop, getLineTimesheet, getLinesAtStop, getNextAtStop, hourRows, nextTripIndex, resolveLine, routesToLines } from '~/features/trains/lines';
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

describe('getLineDayAtStop', () => {
    const day = new Date(2026, 11, 12, 15, 30);
    const at = (hour: number, minute: number, dayOffset = 0) => new Date(2026, 11, 12 + dayOffset, hour, minute);
    const stopTime = (routeId: string, tripId: string, destination: string, when: Date, extra: Partial<TransitousStopTime> = {}): TransitousStopTime =>
        ({
            routeId,
            tripId,
            headsign: 'mission',
            tripTo: { name: destination },
            directionId: 0,
            mode: 'BUS',
            realTime: false,
            place: { name: 'x', stopId: 'stop', lat: 0, lon: 0, departure: when.toISOString() },
            ...extra
        }) as TransitousStopTime;
    const line: StopLine = { ...departureLine('A'), directions: [{ directionId: 0, headsign: 'mission', destination: 'Gare', tripId: 't', departures: [] }] };

    beforeEach(() => getStopTimes.mockReset());

    it('asks the stop from the start of the day, then from where the last window ended, until the day is over', async () => {
        getStopTimes
            .mockResolvedValueOnce([stopTime('A', 'a1', 'Gare', at(8, 0)), stopTime('other', 'o1', 'Gare', at(8, 10)), stopTime('A', 'a2', 'Gare', at(8, 30))])
            .mockResolvedValueOnce([stopTime('A', 'a3', 'Gare', at(23, 50))])
            .mockResolvedValueOnce([stopTime('A', 'a4', 'Gare', at(0, 5, 1))]);
        const departures = await getLineDayAtStop(line, 0, 'stop', day);
        expect(departures.map((departure) => departure.tripId)).toEqual(['a1', 'a2', 'a3']);
        expect(getStopTimes.mock.calls[0][0]).toBe('stop');
        expect(getStopTimes.mock.calls[0][1].time).toEqual(at(0, 0));
        expect(getStopTimes.mock.calls[1][1].time.getTime()).toBeGreaterThan(at(8, 30).getTime());
        expect(getStopTimes).toHaveBeenCalledTimes(3);
    });

    it('keeps a cancelled trip, flagged, and the delay of a live one', async () => {
        const live = stopTime('A', 'a1', 'Gare', at(9, 7), { realTime: true });
        live.place.scheduledDeparture = at(9, 5).toISOString();
        getStopTimes.mockResolvedValueOnce([live, stopTime('A', 'a2', 'Gare', at(10, 0), { cancelled: true })]).mockResolvedValue([]);
        const departures = await getLineDayAtStop(line, 0, 'stop', day);
        expect(departures).toMatchObject([
            { tripId: 'a1', delay: 2, realTime: true, cancelled: false },
            { tripId: 'a2', delay: 0, cancelled: true }
        ]);
    });

    it('lists the trips to the end of the page, else those of the direction', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', 'Gare', at(8, 0)), stopTime('A', 'a2', 'Port', at(8, 10)), stopTime('A', 'a3', 'Port', at(8, 20), { directionId: 1 })]);
        const toEnd = await getLineDayAtStop(line, 0, 'stop', day);
        expect(toEnd.map((departure) => departure.tripId)).toEqual(['a1']);
        const noEnd = await getLineDayAtStop({ ...line, directions: [{ ...line.directions[0], destination: 'Nowhere' }] }, 0, 'stop', day);
        expect(noEnd.map((departure) => departure.tripId)).toEqual(['a1', 'a2']);
    });

    it('gives up after a few windows when the stop never gets past the day', async () => {
        let minute = 0;
        getStopTimes.mockImplementation(async () => [stopTime('A', `a${minute}`, 'Gare', at(0, ++minute))]);
        await getLineDayAtStop(line, 0, 'stop', day);
        expect(getStopTimes.mock.calls.length).toBeLessThanOrEqual(15);
        expect(getStopTimes.mock.calls.length).toBeGreaterThan(1);
    });
});

describe('getNextAtStop', () => {
    const now = new Date(2026, 11, 12, 18, 20);
    const at = (minute: number) => new Date(2026, 11, 12, 18, minute);
    const stopTime = (routeId: string, tripId: string, when: Date, extra: Partial<TransitousStopTime> = {}): TransitousStopTime =>
        ({
            routeId,
            tripId,
            headsign: 'mission',
            tripTo: { name: 'Gare' },
            directionId: 0,
            mode: 'BUS',
            realTime: false,
            place: { name: 'x', stopId: 'stop', lat: 0, lon: 0, departure: when.toISOString() },
            ...extra
        }) as TransitousStopTime;
    const line: StopLine = { ...departureLine('A'), directions: [{ directionId: 0, headsign: 'mission', destination: 'Gare', tripId: 't', departures: [] }] };

    beforeEach(() => getStopTimes.mockReset());

    it('lists the next trips of the line at the stop, not the cancelled ones nor the other lines', async () => {
        getStopTimes.mockResolvedValueOnce([stopTime('A', 'a1', at(24)), stopTime('other', 'o1', at(25)), stopTime('A', 'a2', at(30), { cancelled: true }), stopTime('A', 'a3', at(34)), stopTime('A', 'a4', at(41))]);
        const next = await getNextAtStop(line, 0, 'stop', now, 3);
        expect(next.map((departure) => departure.tripId)).toEqual(['a1', 'a3', 'a4']);
        expect(getStopTimes.mock.calls[0][1].time).toEqual(now);
    });

    it('looks further on when a busy stop fills the window with other lines', async () => {
        getStopTimes.mockResolvedValueOnce([stopTime('other', 'o1', at(25))]).mockResolvedValueOnce([stopTime('A', 'a1', at(40))]).mockResolvedValue([]);
        const next = await getNextAtStop(line, 0, 'stop', now, 3);
        expect(next.map((departure) => departure.tripId)).toEqual(['a1']);
    });
});

describe('hourRows', () => {
    const departure = (hour: number, minute: number, extra: Partial<StopDeparture> = {}): StopDeparture => {
        const time = new Date(2026, 11, 12, hour, minute);
        return { tripId: `${hour}:${minute}`, time, scheduled: time, delay: 0, realTime: false, cancelled: false, ...extra };
    };
    const now = new Date(2026, 11, 12, 18, 20).getTime();

    it('puts the minutes of an hour in a row, hours down, in order', () => {
        const rows = hourRows([departure(19, 1), departure(18, 24), departure(18, 4)], now);
        expect(rows.map((row) => [row.hour, row.times.map((cell) => cell.minute)])).toEqual([
            [18, [4, 24]],
            [19, [1]]
        ]);
    });

    it('fades what is past and fills the next one that is not cancelled', () => {
        const rows = hourRows([departure(18, 4), departure(18, 24, { cancelled: true }), departure(18, 31), departure(19, 1)], now);
        expect(rows.flatMap((row) => row.times.map((cell) => cell.state))).toEqual(['past', 'later', 'next', 'later']);
    });

    it('marks no next one for a day that is not today', () => {
        const rows = hourRows([departure(18, 31)], now, false);
        expect(rows[0].times[0].state).toBe('later');
    });

    it('keeps the delay and the cancellation of a time', () => {
        const [row] = hourRows([departure(18, 31, { delay: 3, cancelled: true })], now);
        expect(row.times[0]).toMatchObject({ delay: 3, cancelled: true });
    });
});

describe('nextTripIndex', () => {
    const now = new Date(2026, 11, 12, 18, 20).getTime();
    const at = (hour: number, minute: number) => new Date(2026, 11, 12, hour, minute);

    it('is the first trip that has not left, skipping a trip that does not stop there', () => {
        expect(nextTripIndex([at(18, 10), null, at(18, 24), at(18, 32)], now)).toBe(2);
    });

    it('is -1 when every trip has left', () => {
        expect(nextTripIndex([at(18, 10), at(18, 12)], now)).toBe(-1);
    });
});

describe('collectStopTimes', () => {
    const start = new Date(2026, 11, 12, 18, 0);
    const at = (minute: number) => new Date(2026, 11, 12, 18, minute);
    const stopTime = (routeId: string, tripId: string, when: Date, extra: Partial<TransitousStopTime> = {}) => ({ routeId, tripId, place: { departure: when.toISOString() }, ...extra }) as TransitousStopTime;
    const line = departureLine('A');
    const options = { count: 40, enough: () => false, time: start, windows: 5 };

    beforeEach(() => {
        getStopTimes.mockReset();
    });

    it('keeps the trips of the line, once each, window after window, each asked from a second after the last time of the one before', async () => {
        getStopTimes
            .mockResolvedValueOnce([stopTime('A', 'a1', at(5)), stopTime('other', 'o1', at(8))])
            .mockResolvedValueOnce([stopTime('A', 'a1', at(5)), stopTime('A', 'a2', at(12))])
            .mockResolvedValueOnce([]);
        const trips = await collectStopTimes(line, 'stop', options);
        expect(trips.map((trip) => trip.tripId)).toEqual(['a1', 'a2']);
        expect(getStopTimes.mock.calls[1][1].time.getTime()).toBe(at(8).getTime() + 1000);
        expect(getStopTimes.mock.calls[2][1].time.getTime()).toBe(at(12).getTime() + 1000);
    });

    it('asks for the count and the mode of the line', async () => {
        getStopTimes.mockResolvedValue([]);
        await collectStopTimes({ ...line, mode: 'TRAM' }, 'stop', options);
        expect(getStopTimes).toHaveBeenCalledWith('stop', { count: 40, time: start, modes: ['TRAM'] });
    });

    it('leaves out what `keep` refuses', async () => {
        getStopTimes.mockResolvedValueOnce([stopTime('A', 'a1', at(5), { cancelled: true }), stopTime('A', 'a2', at(6))]).mockResolvedValue([]);
        const trips = await collectStopTimes(line, 'stop', { ...options, keep: (stopTime) => !stopTime.cancelled });
        expect(trips.map((trip) => trip.tripId)).toEqual(['a2']);
    });

    it('stops as soon as there is enough, told the trips and the last time of the window', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', at(5))]);
        const enough = vi.fn(() => true);
        await collectStopTimes(line, 'stop', { ...options, enough });
        expect(getStopTimes).toHaveBeenCalledTimes(1);
        expect(enough).toHaveBeenCalledWith([expect.objectContaining({ tripId: 'a1' })], at(5).getTime());
    });

    it('stops when a window does not go further than where it was asked from', async () => {
        getStopTimes.mockResolvedValue([stopTime('A', 'a1', at(-5))]);
        await collectStopTimes(line, 'stop', options);
        expect(getStopTimes).toHaveBeenCalledTimes(1);
    });

    it('stops after the windows it was allowed', async () => {
        getStopTimes.mockImplementation(async (_stopId, { time }) => [stopTime('A', `a${time.getTime()}`, new Date(time.getTime() + 60000))]);
        const trips = await collectStopTimes(line, 'stop', { ...options, windows: 3 });
        expect(getStopTimes).toHaveBeenCalledTimes(3);
        expect(trips).toHaveLength(3);
    });
});
