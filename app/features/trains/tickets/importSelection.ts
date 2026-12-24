import { type TicketTrip, legArrivalOf } from '~/features/trains/tickets/ticketLegs';

/** a trip of an import: what the passes say, whether each train is in the live data, and what the tickets already stored hold of it */
export interface TripEntry {
    trip: TicketTrip;
    existing: 'none' | 'adds' | 'same';
    /** per train of the trip */
    found: boolean[];
}

const DAY = 24 * 60 * 60 * 1000;
/** a follow of a far trip starts this long before its first train */
export const FOLLOW_LEAD = DAY;
// a trip further than this is not followed now (the live data of next month says nothing, and a follow takes one of the few slots)
const FOLLOW_NOW_WITHIN = 7 * DAY;

export const tripKeyOf = (trip: TicketTrip) => trip.legs[0].key;

export const followArmAt = (trip: TicketTrip) => trip.legs[0].departureMillis - FOLLOW_LEAD;

/** too far to follow now: the follow is armed for the day before */
export const isFar = (trip: TicketTrip, now: number) => trip.legs[0].departureMillis - now > FOLLOW_NOW_WITHIN;

const startOfDay = (millis: number) => {
    const date = new Date(millis);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
};

export interface DayGroup<T> {
    dayMillis: number;
    daysAway: number;
    items: T[];
}

/** anything with a start, under the day it starts, the soonest first: the trips of an import, the cards of the Following list */
export function groupByDay<T>(items: T[], startOf: (item: T) => number, now: number): DayGroup<T>[] {
    const today = startOfDay(now);
    const groups = new Map<number, DayGroup<T>>();
    for (const item of [...items].sort((first, second) => startOf(first) - startOf(second))) {
        const dayMillis = startOfDay(startOf(item));
        const group = groups.get(dayMillis) ?? { dayMillis, daysAway: Math.round((dayMillis - today) / DAY), items: [] };
        group.items.push(item);
        groups.set(dayMillis, group);
    }
    return [...groups.values()];
}

export interface DateGroup {
    dayMillis: number;
    daysAway: number;
    entries: TripEntry[];
}

/** the trips under the day of their first train, the soonest first */
export function groupByDate(entries: TripEntry[], now: number): DateGroup[] {
    return groupByDay(entries, (entry) => entry.trip.legs[0].departureMillis, now).map(({ items, ...group }) => ({ ...group, entries: items }));
}

/** every trip is ticked but the ones the passes add nothing to */
export function defaultSelected(entries: TripEntry[]) {
    return entries.filter((entry) => entry.existing !== 'same').map((entry) => tripKeyOf(entry.trip));
}

export type TripNote = { kind: 'notFound'; trains: string[] } | { kind: 'far'; armAtMillis: number } | { kind: 'existing'; adds: boolean };

/** what is said under the card of a trip */
export function tripNotes({ existing, found, trip }: TripEntry, now: number): TripNote[] {
    const notes: TripNote[] = [];
    const missing = trip.legs.filter((_, index) => !found[index]).map((leg) => [leg.product, leg.trainNumber].filter(Boolean).join(' '));
    if (missing.length) {
        notes.push({ kind: 'notFound', trains: missing });
    }
    if (isFar(trip, now)) {
        notes.push({ kind: 'far', armAtMillis: followArmAt(trip) });
    }
    if (existing !== 'none') {
        notes.push({ kind: 'existing', adds: existing === 'adds' });
    }
    return notes;
}

/** what the ticked trips become: followed now, armed for later, or kept as tickets only */
export function importCounts(entries: TripEntry[], selected: string[], now: number, follow: boolean) {
    const ticked = entries.filter((entry) => selected.includes(tripKeyOf(entry.trip)));
    const far = follow ? ticked.filter((entry) => isFar(entry.trip, now)).length : 0;
    return { followNow: follow ? ticked.length - far : 0, armed: far, kept: follow ? 0 : ticked.length, selected: ticked.length };
}

/** the line under the title: `2 passes · 3 dates · 4 travellers` */
export function summaryOf(entries: TripEntry[], passes: number, now: number) {
    const travellers = new Set(entries.flatMap(({ trip }) => trip.legs.flatMap((leg) => leg.codes.flatMap((entry) => entry.travellers.map((traveller) => traveller.name ?? entry.code.message)))));
    return { trips: entries.length, passes, dates: groupByDate(entries, now).length, travellers: travellers.size };
}

export const arrivalOfTrip = (trip: TicketTrip) => legArrivalOf(trip.legs[trip.legs.length - 1]);

/** the trips whose follow was asked for far ahead: those that are due now, and when the next one is */
export function armedFollows(trips: TicketTrip[], now: number) {
    const armed = trips.filter((trip) => trip.legs.some((leg) => leg.followAtMillis !== undefined));
    const at = (trip: TicketTrip) => Math.min(...trip.legs.map((leg) => leg.followAtMillis ?? Infinity));
    const later = armed.filter((trip) => at(trip) > now).map(at);
    return { due: armed.filter((trip) => at(trip) <= now), nextAt: later.length ? Math.min(...later) : undefined };
}
