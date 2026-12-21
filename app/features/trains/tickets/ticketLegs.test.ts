import { describe, expect, it } from 'vitest';
import { sncfPass } from '~/features/trains/tickets/passFixtures';
import { type ParsedPass, parsePass } from '~/features/trains/tickets/pkpass';
import { connectionMinutes, groupPasses, groupTrips, mergeLegs, tripTitle } from '~/features/trains/tickets/ticketLegs';

function pass(options: Parameters<typeof sncfPass>[0] = {}): ParsedPass {
    const outcome = parsePass(sncfPass(options));
    if (outcome.kind !== 'accepted') {
        throw new Error('fixture ignored');
    }
    return outcome.pass;
}

const TGV = { product: 'TGV INOUI', number: 'n° 5306', from: 'SAINT-PIERRE DES CORPS', to: 'LYON PART DIEU', departure: '2026-12-25T14:28:00+01:00', arrival: '2026-12-25T17:30:00+01:00', coach: '8' };
const TER = { product: 'TER', number: 'n° 17633', from: 'LYON PART DIEU', to: 'GRENOBLE', departure: '2026-12-25T18:16:00+01:00', arrival: '2026-12-25T19:39:00+01:00' };

describe('groupPasses', () => {
    it('makes one leg of the passes of the same train, one code per traveller', () => {
        const legs = groupPasses([
            pass({ ...TGV, passenger: 'ALICE MARTIN', seat: '892', code: 'code-a' }),
            pass({ ...TGV, passenger: 'BOB DURAND', seat: '889', code: 'code-b' }),
            pass({ ...TGV, passenger: 'CLEO ROY', seat: '888', code: 'code-c' })
        ]);
        expect(legs).toHaveLength(1);
        expect(legs[0]).toMatchObject({ product: 'TGV INOUI', trainNumber: '5306', from: 'Saint-Pierre des Corps', to: 'Lyon Part Dieu', reference: 'ABC123' });
        expect(legs[0].codes.map((entry) => entry.travellers)).toEqual([
            [{ name: 'Alice Martin', coach: '8', seat: '892' }],
            [{ name: 'Bob Durand', coach: '8', seat: '889' }],
            [{ name: 'Cleo Roy', coach: '8', seat: '888' }]
        ]);
    });

    it('makes one code for several travellers when they share it', () => {
        const legs = groupPasses([pass({ ...TGV, passenger: 'ALICE MARTIN', seat: '1', code: 'shared' }), pass({ ...TGV, passenger: 'BOB DURAND', seat: '2', code: 'shared' })]);
        expect(legs[0].codes).toHaveLength(1);
        expect(legs[0].codes[0].travellers.map((traveller) => traveller.seat)).toEqual(['1', '2']);
    });

    it('keeps the trains apart, the first to leave first', () => {
        const legs = groupPasses([pass(TER), pass(TGV)]);
        expect(legs.map((leg) => leg.trainNumber)).toEqual(['5306', '17633']);
    });

    it('reads the same pass twice as one', () => {
        expect(groupPasses([pass(TER), pass(TER)])[0].codes).toHaveLength(1);
    });
});

describe('mergeLegs', () => {
    it('adds the codes of a new pass to a leg already there and keeps what was resolved', () => {
        const [stored] = groupPasses([pass({ ...TGV, passenger: 'ALICE MARTIN', code: 'code-a' })]);
        stored.tripId = 'transitous-trip';
        const merged = mergeLegs([stored], groupPasses([pass({ ...TGV, passenger: 'BOB DURAND', code: 'code-b' }), pass({ ...TGV, passenger: 'ALICE MARTIN', code: 'code-a' })]));
        expect(merged).toHaveLength(1);
        expect(merged[0].tripId).toBe('transitous-trip');
        expect(merged[0].codes).toHaveLength(2);
    });

    it('adds a leg that was not there, in order', () => {
        const merged = mergeLegs(groupPasses([pass(TER)]), groupPasses([pass(TGV)]));
        expect(merged.map((leg) => leg.trainNumber)).toEqual(['5306', '17633']);
    });
});

describe('groupTrips', () => {
    it('chains a train and the one taken at the station where it arrives', () => {
        const trips = groupTrips(groupPasses([pass(TGV), pass(TER)]));
        expect(trips).toHaveLength(1);
        expect(trips[0].legs).toHaveLength(2);
        expect(tripTitle(trips[0])).toBe('Saint-Pierre des Corps → Grenoble');
    });

    it('chains trains booked apart', () => {
        const trips = groupTrips(groupPasses([pass({ ...TGV, reference: 'AAA111' }), pass({ ...TER, reference: 'BBB222' })]));
        expect(trips).toHaveLength(1);
    });

    it('keeps the outward and the return trip of one booking apart', () => {
        const outward = { ...TER, from: 'GRENOBLE', to: 'LYON PART DIEU', departure: '2026-12-20T10:21:00+01:00', arrival: '2026-12-20T11:44:00+01:00', number: 'n° 17616' };
        const trips = groupTrips(groupPasses([pass({ ...outward, reference: 'SAME00' }), pass({ ...TER, from: 'LYON PART DIEU', to: 'GRENOBLE', reference: 'SAME00' })]));
        expect(trips).toHaveLength(2);
    });

    it('keeps trains apart when the wait is too long', () => {
        const late = { ...TER, departure: '2026-12-26T01:16:00+01:00', arrival: '2026-12-26T02:39:00+01:00' };
        expect(groupTrips(groupPasses([pass(TGV), pass(late)]))).toHaveLength(2);
    });

    it('keeps trains apart when the second leaves before the first arrives', () => {
        const early = { ...TER, departure: '2026-12-25T17:00:00+01:00', arrival: '2026-12-25T18:20:00+01:00' };
        expect(groupTrips(groupPasses([pass(TGV), pass(early)]))).toHaveLength(2);
    });

    it('keeps trains apart when the second does not leave from where the first arrives', () => {
        expect(groupTrips(groupPasses([pass(TGV), pass({ ...TER, from: 'MARSEILLE ST CHARLES' })]))).toHaveLength(2);
    });

    it('chains the stations of one city when they are one booking, a short walk apart', () => {
        const first = { ...TGV, to: 'PARIS NORD', arrival: '2026-12-25T17:30:00+01:00' };
        const second = { ...TER, from: 'PARIS GARE DE LYON', departure: '2026-12-25T18:30:00+01:00', arrival: '2026-12-25T21:00:00+01:00', to: 'GRENOBLE' };
        expect(groupTrips(groupPasses([pass({ ...first, reference: 'CITY00' }), pass({ ...second, reference: 'CITY00' })]))).toHaveLength(1);
        expect(groupTrips(groupPasses([pass({ ...first, reference: 'CITY00' }), pass({ ...second, reference: 'OTHER1' })]))).toHaveLength(2);
    });

    it('chains three trains', () => {
        const third = { ...TER, from: 'GRENOBLE', to: 'CHAMBERY CHALLES LES EAUX', number: 'n° 17999', departure: '2026-12-25T20:10:00+01:00', arrival: '2026-12-25T21:00:00+01:00' };
        expect(groupTrips(groupPasses([pass(TGV), pass(TER), pass(third)]))[0].legs).toHaveLength(3);
    });
});

describe('connectionMinutes', () => {
    it('is the time between getting off a train and the next one leaving', () => {
        const [trip] = groupTrips(groupPasses([pass(TGV), pass(TER)]));
        expect(connectionMinutes(trip, 0)).toBe(46);
    });
});
