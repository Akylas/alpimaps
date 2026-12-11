import { describe, expect, it, vi } from 'vitest';

vi.mock('~/features/trains/TransitousService', () => ({ RAIL_MODES: [], transitousService: {} }));
vi.mock('~/helpers/locale', () => ({ lang: 'en' }));

import { callsAt, connect, parseSncfTripShare, pickArrival, pickDepartures, sliceTrip } from '~/features/trains/sharedTrip';

const SHARE = `View my booked trip

Departing on 10/12, from GRENOBLE at 05:46. Arriving at PARIS GARE DE LYON at 08:46 aboard TGV INOUI 6902. Returning on 11/12, from PARIS GARE DE LYON at 18:56. Arriving at GRENOBLE at 22:28 aboard TER 17596. For more details about my trip: https://www.sncf-connect.com/en-en/redirect?tripId=f163d56e-18fa-46e9-9d4a-0a4292ffdfe3&redirection_type=TRIP_IMPORT`;

describe('parseSncfTripShare', () => {
    const now = new Date(2026, 11, 9, 12, 0);

    it('reads the outward and the return train', () => {
        const legs = parseSncfTripShare(SHARE, now);
        expect(legs).toHaveLength(2);
        expect(legs[0]).toMatchObject({ from: 'GRENOBLE', to: 'PARIS GARE DE LYON', trainName: 'TGV INOUI', trainNumber: '6902' });
        expect(legs[0].departure).toEqual(new Date(2026, 11, 10, 5, 46));
        expect(legs[0].arrival).toEqual(new Date(2026, 11, 10, 8, 46));
        expect(legs[1]).toMatchObject({ from: 'PARIS GARE DE LYON', to: 'GRENOBLE', trainName: 'TER', trainNumber: '17596' });
        expect(legs[1].departure).toEqual(new Date(2026, 11, 11, 18, 56));
    });

    it('lands a night train on the next day', () => {
        const night = SHARE.replace('at 08:46', 'at 01:30');
        expect(parseSncfTripShare(night, now)[0].arrival).toEqual(new Date(2026, 11, 11, 1, 30));
    });

    it('takes a date that already went by long ago for next year', () => {
        expect(parseSncfTripShare(SHARE, new Date(2027, 0, 5))[0].departure.getFullYear()).toBe(2026);
        expect(parseSncfTripShare(SHARE, new Date(2027, 8, 5))[0].departure.getFullYear()).toBe(2027);
    });

    it('leaves any other text alone', () => {
        expect(parseSncfTripShare('Grenoble gare', now)).toBeUndefined();
        expect(parseSncfTripShare(SHARE.replace('sncf-connect.com', 'example.com'), now)).toBeUndefined();
    });
});

const place = (name: string, scheduledDeparture: string, scheduledArrival = scheduledDeparture) => ({ name, stopId: name, lat: 0, lon: 0, scheduledDeparture, scheduledArrival });
describe('pickArrival', () => {
    const [, leg] = parseSncfTripShare(SHARE, new Date(2026, 11, 9, 12, 0));
    const arrival = leg.arrival.toISOString();
    const stopTime = (tripShortName: string, scheduledArrival: string) =>
        ({ place: { name: 'Grenoble', lat: 0, lon: 0, scheduledArrival }, tripShortName, tripId: `trip-${tripShortName}-${scheduledArrival}` }) as any;

    it('takes the train with the number of the ticket arriving at the time of the ticket', () => {
        const wanted = stopTime('17596', arrival);
        expect(pickArrival([stopTime('17594', arrival), wanted], leg)).toBe(wanted);
    });

    it('refuses the same number on another day', () => {
        const nextDay = new Date(leg.arrival.getTime() + 24 * 3600 * 1000).toISOString();
        expect(pickArrival([stopTime('17596', nextDay)], leg)).toBeUndefined();
    });
});

describe('pickDepartures', () => {
    const departure = Date.parse('2026-12-11T17:56:00Z');
    const stopTime = (tripShortName: string, scheduledDeparture: string) => ({ place: { name: 'Paris', lat: 0, lon: 0, scheduledDeparture }, tripShortName, tripId: `trip-${tripShortName}` }) as any;

    it('takes the trains leaving at the time of the ticket', () => {
        const picked = pickDepartures([stopTime('6689', '2026-12-11T18:00:00Z'), stopTime('12355', '2026-12-11T17:56:00Z'), stopTime('6279', '2026-12-11T17:56:00Z')], departure);
        expect(picked.map((entry) => entry.tripShortName)).toEqual(['12355', '6279']);
    });

    it('puts the long distance trains first', () => {
        const local = { ...stopTime('RER', '2026-12-11T17:56:00Z'), mode: 'SUBURBAN' };
        const fast = { ...stopTime('12355', '2026-12-11T17:56:00Z'), mode: 'HIGHSPEED_RAIL' };
        expect(pickDepartures([local, fast], departure)[0]).toBe(fast);
    });
});

describe('connect', () => {
    const trip = (tripId: string, stops: [string, string][]): any => {
        const places = stops.map(([name, time]) => place(name, time));
        return { mode: 'HIGHSPEED_RAIL', tripId, from: places[0], intermediateStops: places.slice(1, -1), to: places[places.length - 1], startTime: stops[0][1], endTime: stops[stops.length - 1][1] };
    };
    // 12355: Paris 17:56 → Valence TGV 19:56 → Montpellier. 17596 starts at Valence Ville and calls at Valence TGV
    const first = trip('12355', [
        ['Paris Gare de Lyon', '2026-12-11T17:56:00Z'],
        ['Valence TGV Rhône-Alpes Sud', '2026-12-11T19:56:00Z'],
        ['Montpellier Sud de France', '2026-12-11T21:30:00Z']
    ]);
    const last = trip('17596', [
        ['Valence Ville', '2026-12-11T20:16:00Z'],
        ['Valence TGV', '2026-12-11T20:30:00Z'],
        ['Grenoble', '2026-12-11T21:28:00Z']
    ]);

    it('cuts both trains where the first one reaches the last one', () => {
        const joined = connect(first, last);
        expect(joined.first.to.name).toBe('Valence TGV Rhône-Alpes Sud');
        expect(joined.first.from.name).toBe('Paris Gare de Lyon');
        expect(joined.last.from.name).toBe('Valence TGV');
        expect(joined.last.to.name).toBe('Grenoble');
    });

    it('is nothing when the first train arrives after the last one left', () => {
        const late = trip('12355', [
            ['Paris Gare de Lyon', '2026-12-11T17:56:00Z'],
            ['Valence TGV Rhône-Alpes Sud', '2026-12-11T20:45:00Z']
        ]);
        expect(connect(late, last)).toBeUndefined();
    });
});

describe('sliceTrip', () => {
    const trip = {
        mode: 'HIGHSPEED_RAIL',
        from: place('Grenoble', '2026-12-10T04:46:00Z'),
        intermediateStops: [place('Lyon Part-Dieu', '2026-12-10T06:00:00Z'), place('Mâcon', '2026-12-10T06:30:00Z')],
        to: place('Paris Gare de Lyon', '2026-12-10T07:46:00Z'),
        startTime: '2026-12-10T04:46:00Z',
        endTime: '2026-12-10T07:46:00Z',
        tripId: 'trip'
    } as any;

    it('keeps the stops where the ticket gets on and off, whatever the case and the accents', () => {
        const sliced = sliceTrip(trip, 'LYON PART-DIEU', 'PARIS GARE DE LYON');
        expect(sliced.from.name).toBe('Lyon Part-Dieu');
        expect(sliced.to.name).toBe('Paris Gare de Lyon');
        expect(sliceTrip(trip, undefined, 'MACON').to.name).toBe('Mâcon');
    });

    it('keeps the end of the trip when a stop is not found', () => {
        expect(sliceTrip(trip, 'Nowhere', 'Nowhere')).toMatchObject({ from: { name: 'Grenoble' }, to: { name: 'Paris Gare de Lyon' } });
    });
});

describe('callsAt', () => {
    it('tells if a trip stops at a station', () => {
        const trip = { from: place('Grenoble', ''), intermediateStops: [place('Lyon Part-Dieu', '')], to: place('Paris Gare de Lyon', '') } as any;
        expect(callsAt(trip, 'LYON PART-DIEU')).toBe(true);
        expect(callsAt(trip, 'Valence TGV')).toBe(false);
    });
});
