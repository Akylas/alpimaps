import { describe, expect, it, vi } from 'vitest';

vi.mock('~/features/trains/TransitousService', () => ({ RAIL_MODES: [], transitousService: {} }));
vi.mock('~/helpers/locale', () => ({ lang: 'en' }));

import { parseSncfTripShare, pickItinerary } from '~/features/trains/sharedTrip';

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

const transitLeg = (tripShortName: string, from: string, to: string, departure: string) =>
    ({
        mode: 'HIGHSPEED_RAIL',
        tripShortName,
        tripId: `trip-${tripShortName}`,
        from: { name: from, scheduledDeparture: departure },
        to: { name: to },
        startTime: departure,
        endTime: departure
    }) as any;
const walkLeg = { mode: 'WALK', from: { name: 'START' }, to: { name: 'Paris Gare de Lyon' }, startTime: '2026-12-11T17:50:00Z', endTime: '2026-12-11T17:54:00Z' } as any;
const itinerary = (...legs: any[]) => ({ startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime, duration: 0, transfers: 0, legs });

describe('pickItinerary', () => {
    const [, leg] = parseSncfTripShare(SHARE, new Date(2026, 11, 9, 12, 0));
    // the share names the last train only: the first one is the one leaving at the time of the ticket
    const departure = leg.departure.toISOString();

    it('takes the journey that ends with the train of the ticket, whatever its first train', () => {
        const wanted = itinerary(walkLeg, transitLeg('12355', 'Paris Gare de Lyon', 'Valence TGV', departure), transitLeg('17596', 'Valence TGV', 'Grenoble', departure));
        const other = itinerary(transitLeg('6689', 'Paris Gare de Lyon', 'Lyon Part Dieu', departure), transitLeg('17643', 'Lyon Part Dieu', 'Grenoble', departure));
        expect(pickItinerary([other, wanted], leg)).toBe(wanted);
    });

    it('takes the one leaving the nearest to the time of the ticket when the train runs several days', () => {
        const nextDay = new Date(leg.departure.getTime() + 24 * 3600 * 1000).toISOString();
        const sameDay = itinerary(transitLeg('17596', 'Valence TGV', 'Grenoble', departure));
        expect(pickItinerary([itinerary(transitLeg('17596', 'Valence TGV', 'Grenoble', nextDay)), sameDay], leg)).toBe(sameDay);
    });

    it('refuses the same number on another day, and a journey without it', () => {
        const nextDay = new Date(leg.departure.getTime() + 24 * 3600 * 1000).toISOString();
        expect(pickItinerary([itinerary(transitLeg('17596', 'Valence TGV', 'Grenoble', nextDay))], leg)).toBeUndefined();
        expect(pickItinerary([itinerary(transitLeg('6689', 'Paris Gare de Lyon', 'Grenoble', departure))], leg)).toBeUndefined();
    });
});
