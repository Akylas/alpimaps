const HOUR = 60 * 60 * 1000;
// no delay lasts this long: a trip scheduled to have arrived before is over, and is not even looked up
const IGNORE_AFTER = 24 * HOUR;
// when the live data does not know the train, a delay of this much is still believable
const UNVERIFIED_GRACE = 3 * HOUR;

export type PassedVerdict = 'keep' | 'drop' | 'check';

export interface PassedInput {
    /** the arrival of the last train of the trip, as scheduled */
    scheduledArrivalMillis: number;
    now: number;
    /** the arrival the live data gives, delay included, when it knows the train */
    liveArrivalMillis?: number;
    /** the live data was asked and does not know the train */
    liveUnknown?: boolean;
}

/**
 * Whether a trip is over. `check` is the answer while the schedule says arrived, not long ago, and nothing live is known yet:
 * the caller asks the live data and asks again with what it found (the train may be late, and a ticket still needed).
 */
export function passedVerdict({ liveArrivalMillis, liveUnknown, now, scheduledArrivalMillis }: PassedInput): PassedVerdict {
    if (now < (liveArrivalMillis ?? scheduledArrivalMillis)) {
        return 'keep';
    }
    if (now - scheduledArrivalMillis > IGNORE_AFTER) {
        return 'drop';
    }
    if (liveArrivalMillis !== undefined) {
        return 'drop';
    }
    if (liveUnknown) {
        return now - scheduledArrivalMillis > UNVERIFIED_GRACE ? 'drop' : 'keep';
    }
    return 'check';
}
