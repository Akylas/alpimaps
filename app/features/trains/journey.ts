import { type TransitousItinerary, type TransitousLeg, isRailMode } from '~/features/trains/TransitousService';
import { delayMinutes } from '~/features/trains/stopBoard';

/** a change shorter than this is risky: the journey says so in words as well as in colour */
export const TIGHT_CHANGE_SECONDS = 8 * 60;
/** from this far ahead, the clock time says it all: no countdown */
const COUNTDOWN_LIMIT_MINUTES = 60;

export function isWalkLeg(leg: TransitousLeg) {
    return leg.mode === 'WALK' || leg.mode === 'BIKE' || leg.mode === 'CAR';
}

/** the product, not the trip: "TER", not "TER 857773", "FlixBus", not "FlixBus N1709" */
export function legName(leg: TransitousLeg) {
    if (isWalkLeg(leg)) {
        return '';
    }
    const product = leg.mode === 'COACH' || isRailMode(leg.mode) ? leg.displayName?.replace(/\s+[A-Za-z]{0,2}\d+$/, '') : null;
    return product || leg.routeShortName || leg.displayName || leg.agencyName || '';
}

const seconds = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 1000;

/** the transports of a journey, walking left out */
export function transitLegs(itinerary: TransitousItinerary) {
    return itinerary.legs.filter((leg) => !isWalkLeg(leg));
}

export function changeCount(itinerary: TransitousItinerary) {
    return Math.max(0, transitLegs(itinerary).length - 1);
}

/** The time between getting off the transport at `legIndex` and the next one leaving, walking included. Null after the last transport. */
export function changeSeconds(itinerary: TransitousItinerary, legIndex: number) {
    const { legs } = itinerary;
    if (!legs[legIndex] || isWalkLeg(legs[legIndex])) {
        return null;
    }
    const next = legs.slice(legIndex + 1).find((leg) => !isWalkLeg(leg));
    return next ? seconds(legs[legIndex].endTime, next.startTime) : null;
}

export function isTightChange(duration: number) {
    return duration < TIGHT_CHANGE_SECONDS;
}

export function hasTightChange(itinerary: TransitousItinerary) {
    return itinerary.legs.some((_leg, index) => {
        const duration = changeSeconds(itinerary, index);
        return duration !== null && isTightChange(duration);
    });
}

/** The index of the quickest journey (the earliest arrival on a tie), -1 when there is nothing to compare with. */
export function fastestIndex(itineraries: TransitousItinerary[]) {
    if (!itineraries || itineraries.length < 2) {
        return -1;
    }
    let best = 0;
    itineraries.forEach((itinerary, index) => {
        const current = itineraries[best];
        if (itinerary.duration < current.duration || (itinerary.duration === current.duration && Date.parse(itinerary.endTime) < Date.parse(current.endTime))) {
            best = index;
        }
    });
    return best;
}

/**
 * The widths of the blocks of the journey bar, one per leg, as long as the leg lasts. A leg too short to read keeps `minWidth`
 * and the others share what is left.
 */
export function legBlockWidths(durations: number[], width: number, gap: number, minWidth: number) {
    const usable = width - gap * Math.max(0, durations.length - 1);
    const widths = durations.map(() => minWidth);
    const free = new Set(durations.map((_duration, index) => index));
    let room = usable;
    let settled = false;
    while (!settled && free.size) {
        settled = true;
        const total = [...free].reduce((sum, index) => sum + durations[index], 0);
        for (const index of [...free]) {
            const share = total > 0 ? (room * durations[index]) / total : 0;
            if (share < minWidth) {
                free.delete(index);
                room -= minWidth;
                settled = false;
                break;
            }
            widths[index] = share;
        }
    }
    return widths;
}

export interface JourneyFacts {
    fastest: boolean;
    changes: number;
    /** minutes before it starts, 0 when it has, null when it is far ahead */
    leavesIn: number | null;
    track: string | null;
    /** whole minutes the first transport is late */
    late: number;
    tight: boolean;
}

/** What the results say in words under the bar of a journey. */
export function journeyFacts(itinerary: TransitousItinerary, { now, fastest }: { now: number; fastest: boolean }): JourneyFacts {
    const first = transitLegs(itinerary)[0];
    const minutes = Math.max(0, Math.ceil((Date.parse(itinerary.startTime) - now) / 60000));
    const scheduled = first?.from.scheduledDeparture;
    return {
        fastest,
        changes: changeCount(itinerary),
        leavesIn: minutes >= COUNTDOWN_LIMIT_MINUTES ? null : minutes,
        track: first?.from.track || null,
        late: scheduled ? Math.max(0, delayMinutes(new Date(first.startTime), new Date(scheduled))) : 0,
        tight: hasTightChange(itinerary)
    };
}

/** a point of the journey: where one leg ends and the next starts */
export interface TimelineStop {
    name: string;
    arrival?: string;
    departure?: string;
    before?: TransitousLeg;
    after?: TransitousLeg;
    afterIndex?: number;
    /** under the station where a transport ends and another follows */
    change?: { seconds: number; tight: boolean };
}

export function buildTimelineStops(itinerary: TransitousItinerary, from: { name: string }, to: { name: string }) {
    const result: TimelineStop[] = [];
    itinerary.legs.forEach((leg, index) => {
        if (index === 0) {
            result.push({ name: from.name, departure: leg.startTime, after: leg, afterIndex: index });
        } else {
            const previous = result[result.length - 1];
            previous.departure = leg.startTime;
            previous.after = leg;
            previous.afterIndex = index;
        }
        const duration = changeSeconds(itinerary, index);
        result.push({
            name: index === itinerary.legs.length - 1 ? to.name : leg.to.name,
            arrival: leg.endTime,
            before: leg,
            change: duration === null ? undefined : { seconds: duration, tight: isTightChange(duration) }
        });
    });
    return result;
}
