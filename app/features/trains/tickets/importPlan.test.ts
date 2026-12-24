import { describe, expect, it } from 'vitest';
import { couponPass, flightPass, sncfPass } from '~/features/trains/tickets/passFixtures';
import { planImport, pruneLegs } from '~/features/trains/tickets/importPlan';
import { parsePass } from '~/features/trains/tickets/pkpass';
import { groupPasses } from '~/features/trains/tickets/ticketLegs';

const now = Date.parse('2026-12-21T21:00:00+01:00');
const TGV = { product: 'TGV INOUI', number: 'n° 5306', from: 'SAINT-PIERRE DES CORPS', to: 'LYON PART DIEU', departure: '2026-12-25T14:28:00+01:00', arrival: '2026-12-25T17:30:00+01:00', coach: '8' };
const TER = { product: 'TER', number: 'n° 17633', from: 'LYON PART DIEU', to: 'GRENOBLE', departure: '2026-12-25T18:16:00+01:00', arrival: '2026-12-25T19:39:00+01:00' };
const OLD = { ...TER, number: 'n° 17616', departure: '2026-12-20T10:21:00+01:00', arrival: '2026-12-20T11:44:00+01:00' };
const TODAY = { ...TER, number: 'n° 17000', departure: '2026-12-21T19:00:00+01:00', arrival: '2026-12-21T20:00:00+01:00' };

describe('planImport', () => {
    it('makes a trip of the passes it can read', () => {
        const plan = planImport([sncfPass({ ...TGV, code: 'a' }), sncfPass({ ...TER, code: 'b' })], [], now);
        expect(plan.trips).toHaveLength(1);
        expect(plan.trips[0].trip.legs).toHaveLength(2);
        expect(plan.legs).toHaveLength(2);
        expect(plan.ignored).toEqual([]);
    });

    it('tells what it ignored and why, once per kind of pass', () => {
        const plan = planImport([sncfPass(TER), flightPass(), flightPass(), couponPass(), 'garbage'], [], now);
        expect(plan.ignored).toEqual([
            { reason: 'not_ground_transit', label: 'Example Airways', count: 2 },
            { reason: 'not_boarding_pass', label: 'Example Shop', count: 1 },
            { reason: 'invalid', label: undefined, count: 1 }
        ]);
        expect(plan.trips).toHaveLength(1);
    });

    it('drops a trip that arrived more than a day ago and says so', () => {
        const plan = planImport([sncfPass(OLD), sncfPass(TER)], [], now);
        expect(plan.passed).toBe(1);
        expect(plan.trips.map((entry) => entry.trip.legs[0].trainNumber)).toEqual(['17633']);
        expect(plan.legs.map((leg) => leg.trainNumber)).toEqual(['17633']);
    });

    it('keeps a trip scheduled to have arrived within the day, to look it up', () => {
        const plan = planImport([sncfPass(TODAY)], [], now);
        expect(plan.passed).toBe(0);
        expect(plan.trips).toHaveLength(1);
        expect(plan.trips[0].check).toBe(true);
    });

    it('does not ask for a check of a trip to come', () => {
        expect(planImport([sncfPass(TER)], [], now).trips[0].check).toBe(false);
    });

    it('merges with the tickets already stored, and plans only the trips it touches', () => {
        const stored = groupPasses(
            [sncfPass({ ...TGV, code: 'a' })].map((json) => {
                const outcome = parsePass(json);
                if (outcome.kind !== 'accepted') {
                    throw new Error('fixture ignored');
                }
                return outcome.pass;
            })
        );
        const plan = planImport([sncfPass({ ...TER, code: 'b' })], stored, now);
        // the train just imported joins the one stored: one trip of two trains
        expect(plan.trips).toHaveLength(1);
        expect(plan.trips[0].trip.legs).toHaveLength(2);
        expect(plan.legs).toHaveLength(2);
    });

    it('has nothing to add when no pass is a ticket', () => {
        const plan = planImport([flightPass()], [], now);
        expect(plan.trips).toEqual([]);
        expect(plan.legs).toEqual([]);
    });
});

describe('pruneLegs', () => {
    const legsOf = (...options: Parameters<typeof sncfPass>[0][]) =>
        planImport(
            options.map((option) => sncfPass(option)),
            [],
            Date.parse('2026-12-10T12:00:00+01:00')
        ).legs;

    it('drops a trip that arrived more than a day ago and keeps one to come', () => {
        const { legs } = pruneLegs(legsOf(OLD, TER), now, () => undefined);
        expect(legs.map((leg) => leg.trainNumber)).toEqual(['17633']);
    });

    it('asks about a trip scheduled to have arrived within the day', () => {
        const { check, legs } = pruneLegs(legsOf(TODAY), now, () => undefined);
        expect(legs).toHaveLength(1);
        expect(check.map((trip) => trip.legs[0].trainNumber)).toEqual(['17000']);
    });

    it('drops it when the live data says it arrived, keeps it while the train is late', () => {
        expect(pruneLegs(legsOf(TODAY), now, () => now - 60000).legs).toEqual([]);
        expect(pruneLegs(legsOf(TODAY), now, () => now + 30 * 60000).legs).toHaveLength(1);
    });
});

describe('planImport, what the passes add', () => {
    const stored = () => planImport([sncfPass({ ...TGV, code: 'a' }), sncfPass({ ...TER, code: 'b' })], [], now).legs;

    it('says a trip is new when none of its trains is stored', () => {
        expect(planImport([sncfPass(TER)], [], now).trips[0].existing).toBe('none');
    });

    it('says a trip is already there when the same passes come again', () => {
        const plan = planImport([sncfPass({ ...TGV, code: 'a' }), sncfPass({ ...TER, code: 'b' })], stored(), now);
        expect(plan.trips[0].existing).toBe('same');
    });

    it('says a pass adds when its train is stored but its code is not', () => {
        const plan = planImport([sncfPass({ ...TER, passenger: 'BOB DURAND', code: 'another' })], stored(), now);
        expect(plan.trips[0].existing).toBe('adds');
    });

    it('counts the passes read and keeps the trips that are over to list them', () => {
        const plan = planImport([sncfPass(OLD), sncfPass(TER), flightPass()], [], now);
        expect(plan.passCount).toBe(2);
        expect(plan.leftOut.map((trip) => trip.legs[0].trainNumber)).toEqual(['17616']);
    });
});
