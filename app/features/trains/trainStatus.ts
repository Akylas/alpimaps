import type { TimedStop, TrainPosition } from '~/features/trains/livePosition';

const MINUTE = 60 * 1000;
// from this delay a train is said late, as the follow does
const LATE_MINUTES = 2;

export interface TrainStatus {
    kind: 'cancelled' | 'waiting' | 'late' | 'onTime' | 'arrived';
    /** while it waits at the stop you board */
    minutesToDeparture?: number;
    /** at the stop you board before it left, at the one you get off at after */
    delayMinutes: number;
    /** on its way */
    nextStopIndex?: number;
}

/** What a train page says in words: when it leaves, how late it is, the stop it comes to. */
export function trainStatusOf({
    boardingIndex,
    cancelled,
    destinationIndex,
    now,
    position,
    scheduled,
    stops
}: {
    stops: TimedStop[];
    position: TrainPosition | undefined;
    boardingIndex: number;
    destinationIndex: number;
    /** the timetable's times of the stop you board and the one you get off at, when the feed has them */
    scheduled: { departure?: number; arrival?: number };
    now: number;
    cancelled?: boolean;
}): TrainStatus {
    const departure = stops[boardingIndex]?.departureMillis;
    const arrival = stops[destinationIndex]?.arrivalMillis;
    const delayOf = (actual: number | undefined, planned: number | undefined) => (actual && planned ? Math.round((actual - planned) / MINUTE) : 0);
    if (cancelled) {
        return { kind: 'cancelled', delayMinutes: 0 };
    }
    if (position?.phase === 'arrived' || (arrival !== undefined && now >= arrival)) {
        return { kind: 'arrived', delayMinutes: delayOf(arrival, scheduled.arrival) };
    }
    // the train may have left a stop before the one you board at
    if (!position || position.phase === 'beforeDeparture' || (departure !== undefined && now < departure)) {
        return { kind: 'waiting', minutesToDeparture: departure === undefined ? undefined : Math.max(0, Math.round((departure - now) / MINUTE)), delayMinutes: delayOf(departure, scheduled.departure) };
    }
    const delay = delayOf(arrival, scheduled.arrival);
    return { kind: delay >= LATE_MINUTES ? 'late' : 'onTime', delayMinutes: delay, nextStopIndex: Math.min(stops.length - 1, position.stopIndex + 1) };
}
