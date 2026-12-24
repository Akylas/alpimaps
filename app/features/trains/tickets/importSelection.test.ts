import { describe, expect, it } from 'vitest';
import { sncfPass } from '~/features/trains/tickets/passFixtures';
import { planImport } from '~/features/trains/tickets/importPlan';
import {
    FOLLOW_LEAD,
    type TripEntry,
    armedFollows,
    defaultSelected,
    followArmAt,
    groupByDate,
    groupByDay,
    importCounts,
    isFar,
    summaryOf,
    tripKeyOf,
    tripNotes
} from '~/features/trains/tickets/importSelection';

const now = Date.parse('2026-12-21T21:00:00+01:00');
const TER = { product: 'TER', number: 'n° 17633', from: 'LYON PART DIEU', to: 'GRENOBLE', departure: '2026-12-25T18:16:00+01:00', arrival: '2026-12-25T19:39:00+01:00' };
const TGV = { product: 'TGV INOUI', number: 'n° 5306', from: 'SAINT-PIERRE DES CORPS', to: 'LYON PART DIEU', departure: '2026-12-25T14:28:00+01:00', arrival: '2026-12-25T17:30:00+01:00', coach: '8' };
const BACK = { product: 'TER', number: 'n° 17000', from: 'GRENOBLE', to: 'CHAMBERY CHALLES LES EAUX', departure: '2027-01-03T16:05:00+01:00', arrival: '2027-01-03T17:03:00+01:00' };
const OTHER_DAY = { product: 'TGV INOUI', number: 'n° 6900', from: 'GRENOBLE', to: 'SAINT-PIERRE DES CORPS', departure: '2026-12-26T09:12:00+01:00', arrival: '2026-12-26T14:20:00+01:00' };

function entries(options: Parameters<typeof sncfPass>[0][], stored = [] as ReturnType<typeof planImport>['legs']): TripEntry[] {
    return planImport(
        options.map((option) => sncfPass(option)),
        stored,
        now
    ).trips.map(({ existing, trip }) => ({ existing, found: trip.legs.map(() => true), trip }));
}

describe('groupByDate', () => {
    it('groups the trips under the day of their first train, the soonest first', () => {
        const groups = groupByDate(entries([BACK, TGV, TER, OTHER_DAY]), now);
        expect(groups.map((group) => group.entries.map((entry) => entry.trip.legs[0].trainNumber))).toEqual([['5306'], ['6900'], ['17000']]);
    });

    it('says how far away each day is', () => {
        const groups = groupByDate(entries([TGV, OTHER_DAY, BACK]), now);
        expect(groups.map((group) => group.daysAway)).toEqual([4, 5, 13]);
    });

    it('has no group without trips', () => {
        expect(groupByDate([], now)).toEqual([]);
    });
});

describe('defaultSelected', () => {
    it('ticks every trip but the ones the pass adds nothing to', () => {
        const stored = planImport([sncfPass(OTHER_DAY)], [], now).legs;
        const list = entries([TGV, OTHER_DAY], stored);
        expect(defaultSelected(list)).toEqual([tripKeyOf(list[0].trip)]);
    });

    it('ticks a trip a pass adds a seat to', () => {
        const stored = planImport([sncfPass({ ...TER, code: 'a' })], [], now).legs;
        const list = entries([{ ...TER, passenger: 'BOB DURAND', code: 'b' }], stored);
        expect(list[0].existing).toBe('adds');
        expect(defaultSelected(list)).toHaveLength(1);
    });
});

describe('tripNotes', () => {
    it('says which train is not in the live data', () => {
        const [entry] = entries([TGV, TER]);
        expect(tripNotes({ ...entry, found: [true, false] }, now)).toEqual([{ kind: 'notFound', trains: ['TER 17633'] }]);
    });

    it('says a far trip is followed from the day before', () => {
        const [entry] = entries([BACK]);
        const notes = tripNotes(entry, now);
        expect(notes).toEqual([{ kind: 'far', armAtMillis: Date.parse('2027-01-02T16:05:00+01:00') }]);
    });

    it('says a trip already in the tickets has nothing to add', () => {
        const stored = planImport([sncfPass({ ...TER, code: 'a' })], [], now).legs;
        const [entry] = entries([{ ...TER, code: 'a' }], stored);
        expect(tripNotes(entry, now)).toContainEqual({ kind: 'existing', adds: false });
    });

    it('has no note for a trip near and in the live data', () => {
        expect(tripNotes(entries([TER])[0], now)).toEqual([]);
    });
});

describe('followArmAt, isFar', () => {
    it('arms the follow the day before the first train', () => {
        const [entry] = entries([TGV]);
        expect(followArmAt(entry.trip)).toBe(Date.parse('2026-12-25T14:28:00+01:00') - FOLLOW_LEAD);
        expect(isFar(entry.trip, now)).toBe(false);
        expect(isFar(entry.trip, now - 4 * 24 * 3600 * 1000)).toBe(true);
    });
});

describe('importCounts', () => {
    it('splits the ticked trips into those followed now, those armed for later and those kept as tickets', () => {
        const list = entries([TGV, BACK, OTHER_DAY]);
        const selected = list.map((entry) => tripKeyOf(entry.trip));
        expect(importCounts(list, selected, now, true)).toEqual({ followNow: 2, armed: 1, kept: 0, selected: 3 });
        expect(importCounts(list, selected.slice(0, 2), now, false)).toEqual({ followNow: 0, armed: 0, kept: 2, selected: 2 });
    });
});

describe('summaryOf', () => {
    it('counts the passes, the dates and the travellers', () => {
        const list = entries([{ ...TGV, passenger: 'ALICE MARTIN', code: 'a' }, { ...TGV, passenger: 'BOB DURAND', code: 'b' }, OTHER_DAY]);
        expect(summaryOf(list, 3, now)).toEqual({ trips: 2, passes: 3, dates: 2, travellers: 2 });
    });
});

describe('armedFollows', () => {
    it('finds the trips whose follow is due, and when the next one is', () => {
        const list = entries([TGV, BACK, OTHER_DAY]);
        const armed = list.map((entry) => ({ ...entry.trip, legs: entry.trip.legs.map((leg) => ({ ...leg, followAtMillis: followArmAt(entry.trip) })) }));
        const at = Date.parse('2026-12-25T10:00:00+01:00');
        const { due, nextAt } = armedFollows(armed, at);
        expect(due.map((trip) => trip.legs[0].trainNumber)).toEqual(['5306', '6900']);
        expect(nextAt).toBe(followArmAt(list[2].trip));
    });

    it('ignores the trips that are not armed', () => {
        expect(
            armedFollows(
                entries([TGV]).map((entry) => entry.trip),
                now
            )
        ).toEqual({ due: [], nextAt: undefined });
    });
});

describe('groupByDay', () => {
    it('groups anything with a start under its day, soonest first', () => {
        const items = [
            { id: 'late', start: Date.parse('2027-01-03T16:05:00+01:00') },
            { id: 'early', start: Date.parse('2026-12-25T14:28:00+01:00') },
            { id: 'same-day', start: Date.parse('2026-12-25T18:16:00+01:00') }
        ];
        const groups = groupByDay(items, (item) => item.start, now);
        expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([['early', 'same-day'], ['late']]);
        expect(groups.map((group) => group.daysAway)).toEqual([4, 13]);
    });
});
