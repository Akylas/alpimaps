import { describe, expect, it, vi } from 'vitest';

vi.mock('~/features/trains/TransitousService', () => ({ RAIL_MODES: [], transitousService: {} }));
vi.mock('~/features/trains/SncfRealtimeService', () => ({ addSncfRealtime: async (stopTimes: unknown[]) => stopTimes }));
vi.mock('~/helpers/locale', () => ({ lang: 'en' }));

import { sncfPass } from '~/features/trains/tickets/passFixtures';
import { parsePass } from '~/features/trains/tickets/pkpass';
import { realtimeOverlay } from '~/features/trains/tickets/realtime';
import { groupPasses } from '~/features/trains/tickets/ticketLegs';
import { followableItinerary, legTransitLeg, liveArrivalOf, sharedLegOf } from '~/features/trains/tickets/ticketResolve';
import type { TransitousItinerary, TransitousLeg } from '~/features/trains/TransitousService';

const [leg] = groupPasses(
    [sncfPass({ product: 'TGV INOUI', number: 'n° 5306', from: 'SAINT-PIERRE DES CORPS', to: 'LYON PART DIEU', departure: '2026-12-25T14:28:00+01:00', arrival: '2026-12-25T17:30:00+01:00' })].map(
        (json) => {
            const outcome = parsePass(json);
            if (outcome.kind !== 'accepted') {
                throw new Error('fixture ignored');
            }
            return outcome.pass;
        }
    )
);

const transitLeg = (tripId: string, shortName: string, arrival?: string): TransitousLeg =>
    ({
        mode: 'HIGHSPEED_RAIL',
        tripId,
        tripShortName: shortName,
        from: { name: 'Saint-Pierre des Corps', stopId: 'a', lat: 0, lon: 0, scheduledDeparture: '2026-12-25T13:28:00Z' },
        to: { name: 'Lyon Part-Dieu', stopId: 'b', lat: 0, lon: 0, scheduledArrival: '2026-12-25T16:30:00Z', arrival },
        startTime: '2026-12-25T13:28:00Z',
        endTime: '2026-12-25T16:30:00Z',
        duration: 0,
        realTime: false
    }) as TransitousLeg;

const itineraryOf = (...legs: TransitousLeg[]): TransitousItinerary => ({ startTime: legs[0].startTime, endTime: legs[legs.length - 1].endTime, duration: 0, transfers: legs.length - 1, legs });

describe('sharedLegOf', () => {
    it('asks for the train of the leg with its stations and times', () => {
        expect(sharedLegOf(leg)).toEqual({
            from: 'Saint-Pierre des Corps',
            to: 'Lyon Part Dieu',
            trainName: 'TGV INOUI',
            trainNumber: '5306',
            departure: new Date('2026-12-25T14:28:00+01:00'),
            arrival: new Date('2026-12-25T17:30:00+01:00')
        });
    });
});

describe('legTransitLeg', () => {
    it('takes the train of the number the ticket names', () => {
        const itinerary = itineraryOf(transitLeg('first', '12355'), transitLeg('wanted', '5306'));
        expect(legTransitLeg(itinerary, leg).tripId).toBe('wanted');
    });

    it('takes the last train when none has the number', () => {
        expect(legTransitLeg(itineraryOf(transitLeg('first', '1'), transitLeg('last', '2')), leg).tripId).toBe('last');
    });

    it('has none when the timetable did not have the train', () => {
        expect(legTransitLeg(undefined, leg)).toBeUndefined();
    });
});

describe('liveArrivalOf', () => {
    it('is the real arrival, delay included', () => {
        expect(liveArrivalOf(transitLeg('t', '5306', '2026-12-25T16:42:00Z'))).toBe(Date.parse('2026-12-25T16:42:00Z'));
    });

    it('is the scheduled arrival when the feed gives no other', () => {
        expect(liveArrivalOf(transitLeg('t', '5306'))).toBe(Date.parse('2026-12-25T16:30:00Z'));
    });

    it('is unknown for a train not found', () => {
        expect(liveArrivalOf(undefined)).toBeUndefined();
    });
});

describe('followableItinerary', () => {
    it('joins the trains found, in order', () => {
        const joined = followableItinerary([itineraryOf(transitLeg('one', '1')), undefined, itineraryOf(transitLeg('three', '3'))]);
        expect(joined.legs.map((joinedLeg) => joinedLeg.tripId)).toEqual(['one', 'three']);
    });

    it('is nothing when no train was found', () => {
        expect(followableItinerary([undefined])).toBeUndefined();
    });
});

describe('realtimeOverlay', () => {
    it('leaves the stop times of another operator as Transitous has them', async () => {
        const stopTimes = [{ tripShortName: '1' }] as never;
        expect(await realtimeOverlay('transitous')(stopTimes, false)).toBe(stopTimes);
    });

    it('patches the SNCF family with its own feed, and does so for a follow made before operators existed', () => {
        expect(realtimeOverlay('sncf-gtfs-rt')).toBe(realtimeOverlay(undefined));
        expect(realtimeOverlay('sncf-gtfs-rt')).not.toBe(realtimeOverlay('transitous'));
    });
});
