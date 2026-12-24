import { type IgnoreReason, type ParsedPass, parsePass } from '~/features/trains/tickets/pkpass';
import { type LegCode, type TicketLeg, type TicketTrip, groupPasses, groupTrips, legArrivalOf, mergeLegs } from '~/features/trains/tickets/ticketLegs';
import { passedVerdict } from '~/features/trains/tickets/ticketLifecycle';

export interface IgnoredPasses {
    reason: IgnoreReason;
    label?: string;
    count: number;
}

export interface PlannedTrip {
    trip: TicketTrip;
    /** scheduled to have arrived within the day: the live data says whether it really did */
    check: boolean;
    /** what the tickets already stored hold of it: none, all (nothing to add) or its trains with codes to add */
    existing: 'none' | 'adds' | 'same';
}

export interface ImportPlan {
    /** every leg to store: the ones already there and the new ones, without the trips that are over */
    legs: TicketLeg[];
    /** the trips the new passes are part of */
    trips: PlannedTrip[];
    ignored: IgnoredPasses[];
    /** trips left out because they arrived more than a day ago */
    passed: number;
    /** the passes read that are train or bus tickets */
    passCount: number;
    /** the trips of `passed`, to list them */
    leftOut: TicketTrip[];
}

const arrivalOfTrip = (trip: TicketTrip) => legArrivalOf(trip.legs[trip.legs.length - 1]);

/** What to do with the passes of a share: which trips they make with the tickets already stored, what is ignored, what is over. */
export function planImport(jsons: string[], stored: TicketLeg[], now: number): ImportPlan {
    const passes: ParsedPass[] = [];
    const ignored: IgnoredPasses[] = [];
    for (const json of jsons) {
        const outcome = parsePass(json);
        if (outcome.kind === 'accepted') {
            passes.push(outcome.pass);
            continue;
        }
        const known = ignored.find((entry) => entry.reason === outcome.reason && entry.label === outcome.label);
        if (known) {
            known.count++;
        } else {
            ignored.push({ reason: outcome.reason, label: outcome.label, count: 1 });
        }
    }
    const incoming = groupPasses(passes);
    const incomingByKey = new Map(incoming.map((leg) => [leg.key, leg]));
    const storedByKey = new Map(stored.map((leg) => [leg.key, leg]));
    const trips = groupTrips(mergeLegs(stored, incoming));
    const kept: PlannedTrip[] = [];
    const leftOut: TicketTrip[] = [];
    for (const trip of trips) {
        const verdict = passedVerdict({ scheduledArrivalMillis: arrivalOfTrip(trip), now });
        const touched = trip.legs.some((leg) => incomingByKey.has(leg.key));
        if (verdict === 'drop') {
            if (touched) {
                leftOut.push(trip);
            }
        } else {
            kept.push({ trip, check: verdict === 'check' && touched, existing: existingOf(trip, incomingByKey, storedByKey) });
        }
    }
    return {
        legs: kept.flatMap((entry) => entry.trip.legs),
        trips: kept.filter((entry) => entry.trip.legs.some((leg) => incomingByKey.has(leg.key))),
        ignored,
        passed: leftOut.length,
        passCount: passes.length,
        leftOut
    };
}

const sameCode = (first: LegCode, second: LegCode) => first.code.format === second.code.format && first.code.message === second.code.message;

/** what the tickets already stored hold of a trip: none of it, all of it (the same passes again), or its trains with codes to add */
function existingOf(trip: TicketTrip, incoming: Map<string, TicketLeg>, stored: Map<string, TicketLeg>): PlannedTrip['existing'] {
    const touched = trip.legs.filter((leg) => incoming.has(leg.key));
    if (!touched.some((leg) => stored.has(leg.key))) {
        return 'none';
    }
    const adds = touched.some((leg) => !stored.has(leg.key) || incoming.get(leg.key).codes.some((entry) => !stored.get(leg.key).codes.some((known) => sameCode(known, entry))));
    return adds ? 'adds' : 'same';
}

/**
 * The stored tickets without the trips that are over. `liveArrivalOf`: when the live data says the trip ends (`null`: it was asked and
 * does not know the train). The trips still to check, scheduled to have arrived within the day with nothing known, are kept and returned.
 */
export function pruneLegs(legs: TicketLeg[], now: number, liveArrivalOf: (trip: TicketTrip) => number | null | undefined): { legs: TicketLeg[]; check: TicketTrip[] } {
    const kept: TicketLeg[] = [];
    const check: TicketTrip[] = [];
    for (const trip of groupTrips(legs)) {
        const live = liveArrivalOf(trip);
        const verdict = passedVerdict({ scheduledArrivalMillis: arrivalOfTrip(trip), now, liveArrivalMillis: live ?? undefined, liveUnknown: live === null });
        if (verdict === 'drop') {
            continue;
        }
        if (verdict === 'check') {
            check.push(trip);
        }
        kept.push(...trip.legs);
    }
    return { legs: kept, check };
}
