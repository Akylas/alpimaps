import { describe, expect, it } from 'vitest';
import { sncfPass } from '~/features/trains/tickets/passFixtures';
import { parsePass } from '~/features/trains/tickets/pkpass';
import { groupPasses, groupTrips } from '~/features/trains/tickets/ticketLegs';
import { currentPageIndex, legsForFollow, pageOfLeg, pagesOf, seatSummary, tripsWithFollows } from '~/features/trains/tickets/ticketPager';
import type { ItineraryFollow } from '~/features/trains/trainFollow';

function legsOf(...options: Parameters<typeof sncfPass>[0][]) {
    return groupPasses(
        options.map((option) => {
            const outcome = parsePass(sncfPass(option));
            if (outcome.kind !== 'accepted') {
                throw new Error('fixture ignored');
            }
            return outcome.pass;
        })
    );
}

const TGV = { product: 'TGV INOUI', number: 'n° 5306', from: 'SAINT-PIERRE DES CORPS', to: 'LYON PART DIEU', departure: '2026-12-25T14:28:00+01:00', arrival: '2026-12-25T17:30:00+01:00', coach: '8' };
const TER = { product: 'TER', number: 'n° 17633', from: 'LYON PART DIEU', to: 'GRENOBLE', departure: '2026-12-25T18:16:00+01:00', arrival: '2026-12-25T19:39:00+01:00' };

const threeTravellers = () =>
    legsOf(
        { ...TGV, passenger: 'ALICE MARTIN', seat: '892', code: 'a' },
        { ...TGV, passenger: 'BOB DURAND', seat: '889', code: 'b' },
        { ...TGV, passenger: 'CLEO ROY', seat: '888', code: 'c' },
        { ...TER, passenger: 'ALICE MARTIN', code: 'd' },
        { ...TER, passenger: 'BOB DURAND', code: 'e' },
        { ...TER, passenger: 'CLEO ROY', code: 'f' }
    );

describe('pagesOf', () => {
    it('has one page per code, in the order of the trains', () => {
        const pages = pagesOf(threeTravellers());
        expect(pages).toHaveLength(6);
        expect(pages.map((page) => [page.legIndex, page.codeIndex])).toEqual([
            [0, 0],
            [0, 1],
            [0, 2],
            [1, 0],
            [1, 1],
            [1, 2]
        ]);
    });
});

describe('currentPageIndex', () => {
    const pages = pagesOf(threeTravellers());

    it('opens on the first code before the first train leaves', () => {
        expect(currentPageIndex(pages, Date.parse('2026-12-25T12:00:00+01:00'))).toBe(0);
    });

    it('stays on the train taken until it arrives', () => {
        expect(currentPageIndex(pages, Date.parse('2026-12-25T16:00:00+01:00'))).toBe(0);
    });

    it('moves on to the next train once the first arrived', () => {
        expect(currentPageIndex(pages, Date.parse('2026-12-25T17:35:00+01:00'))).toBe(3);
    });

    it('stays on the last code after the last train', () => {
        expect(currentPageIndex(pages, Date.parse('2026-12-26T08:00:00+01:00'))).toBe(3);
    });

    it('has no page to open on when there is no code', () => {
        expect(currentPageIndex([], Date.now())).toBe(0);
    });
});

describe('pageOfLeg', () => {
    it('finds the first code of a train', () => {
        const legs = threeTravellers();
        expect(pageOfLeg(pagesOf(legs), legs[1].key)).toBe(3);
        expect(pageOfLeg(pagesOf(legs), 'unknown')).toBe(-1);
    });
});

describe('seatSummary', () => {
    it('lists the seats of travellers in one coach', () => {
        expect(seatSummary(threeTravellers()[0])).toEqual({ coaches: ['8'], seats: ['892', '889', '888'], travellers: 3 });
    });

    it('has no seat for a train without reservation', () => {
        expect(seatSummary(threeTravellers()[1])).toEqual({ coaches: [], seats: [], travellers: 3 });
    });
});

describe('legsForFollow', () => {
    const follow = (tripIds: string[]): ItineraryFollow => ({
        id: tripIds.join('+'),
        kind: 'itinerary',
        title: 'x',
        legs: tripIds.map((tripId) => ({ trainName: 'TER', from: 'a', to: 'b', tripId, fromStopId: 'a', toStopId: 'b', scheduledDepartureMillis: 0, scheduledArrivalMillis: 0 })),
        scheduledArrivalMillis: 0,
        createdAtMillis: 0
    });

    it('finds the tickets of the trains of a follow, in the order of the follow', () => {
        const legs = threeTravellers();
        legs[0].tripId = 'trip-tgv';
        legs[1].tripId = 'trip-ter';
        expect(legsForFollow(follow(['trip-tgv', 'trip-ter']), legs).map((leg) => leg.trainNumber)).toEqual(['5306', '17633']);
        expect(legsForFollow(follow(['trip-ter']), legs).map((leg) => leg.trainNumber)).toEqual(['17633']);
        expect(legsForFollow(follow(['other']), legs)).toEqual([]);
    });
});

describe('tripsWithFollows', () => {
    it('tells the trips followed from the ones that are not', () => {
        const legs = threeTravellers();
        legs[0].tripId = 'trip-tgv';
        legs[1].tripId = 'trip-ter';
        const trips = groupTrips(legs);
        const follows = [
            { id: 'trip-tgv+trip-ter', kind: 'itinerary', title: 't', legs: [{ tripId: 'trip-tgv' }, { tripId: 'trip-ter' }], scheduledArrivalMillis: 0, createdAtMillis: 0 }
        ] as unknown as ItineraryFollow[];
        expect(tripsWithFollows(trips, follows).map((entry) => entry.followId)).toEqual(['trip-tgv+trip-ter']);
        expect(tripsWithFollows(trips, []).map((entry) => entry.followId)).toEqual([undefined]);
    });
});
