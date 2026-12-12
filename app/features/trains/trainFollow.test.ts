import { describe, expect, it } from 'vitest';

import type { TransitousLeg, TransitousPlace } from '~/features/trains/TransitousService';
import { buildItineraryFollow, departureItinerary } from '~/features/trains/trainFollow';

function place(name: string, stopId: string, hour: number): TransitousPlace {
    const time = new Date(2026, 11, 11, hour, 0).toISOString();
    return { name, stopId, lat: 0, lon: 0, arrival: time, departure: time, scheduledArrival: time, scheduledDeparture: time } as TransitousPlace;
}

const GRENOBLE = place('Grenoble', 'a', 6);
const VALENCE = place('Valence TGV', 'b', 7);
const PARIS = place('Paris Gare de Lyon', 'c', 9);

const TRIP = {
    mode: 'HIGHSPEED_RAIL',
    from: GRENOBLE,
    to: PARIS,
    startTime: GRENOBLE.departure,
    endTime: PARIS.arrival,
    duration: 3 * 3600,
    realTime: true,
    displayName: 'TGV INOUI 6902',
    tripId: 'trip-6902',
    tripFrom: GRENOBLE,
    tripTo: PARIS,
    intermediateStops: [VALENCE]
} as TransitousLeg;

describe('departureItinerary', () => {
    it('rides from the stop the train is taken at to its terminus', () => {
        const itinerary = departureItinerary(TRIP, VALENCE);
        expect(itinerary.legs).toHaveLength(1);
        expect(itinerary.legs[0]).toMatchObject({ tripId: 'trip-6902', from: { name: 'Valence TGV' }, to: { name: 'Paris Gare de Lyon' }, startTime: VALENCE.departure });
        expect(itinerary.startTime).toBe(VALENCE.departure);
        expect(itinerary.endTime).toBe(PARIS.arrival);
    });

    it('can be followed, from the stop the user is at', () => {
        const follow = buildItineraryFollow(departureItinerary(TRIP, VALENCE), 'Valence TGV → Paris Gare de Lyon', 0);
        expect(follow.legs).toHaveLength(1);
        expect(follow.legs[0]).toMatchObject({ from: 'Valence TGV', fromStopId: 'b', to: 'Paris Gare de Lyon', scheduledDepartureMillis: Date.parse(VALENCE.scheduledDeparture) });
    });
});
