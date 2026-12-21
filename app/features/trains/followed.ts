import {
    type ArrivalFollow,
    type ArrivalModel,
    type ItineraryFollow,
    type ItineraryLegFollow,
    type ItineraryModel,
    type TrainFollow,
    type TrainFollowStatus,
    type TrainModel,
    buildScheduleModel,
    statusOf
} from '~/features/trains/trainFollow';

const MINUTE = 60 * 1000;
// a change under this many minutes is at risk when it already lost time: the widget and the notifications say the same
const RISKY_BELOW = 10;
// the delay from which a train is said late, as the status of the follow does
const RISKY_DELAY = 2;

export type ChangeState = 'ok' | 'risk' | 'missed' | 'cancelled';

export interface FollowedChip {
    name: string;
    number?: string;
    color?: string;
    textColor?: string;
}

/** The change after a train of a followed trip: where to get off, where to get on, and the time between. */
export interface FollowedChange {
    station: string;
    arriveMillis: number;
    arriveTrack?: string;
    leaveMillis: number;
    leaveTrack?: string;
    leaveTrackWas?: string;
    minutes: number;
    scheduledMinutes: number;
    state: ChangeState;
    next: FollowedChip;
    /** how late the train we are on gets there */
    arrivalDelay: number;
}

/** `waiting`: not left yet, `onBoard`: riding one of the trains, `arrived`: the last one is there */
export type FollowedPhase = 'waiting' | 'onBoard' | 'arrived' | 'changeMissed';

export interface FollowedCard {
    id: string;
    kind: TrainFollow['kind'];
    /** the first chip of a trip is the first train; for a trip with changes there is one chip per train */
    chips: FollowedChip[];
    title: string;
    phase: FollowedPhase;
    /** the worst of the train's own state and its change's */
    status: TrainFollowStatus;
    delayMinutes: number;
    /** departure while waiting, arrival after */
    timeMillis: number;
    scheduledMillis: number;
    track?: string;
    /** the track is where the train arrives, not where it leaves from */
    trackIsArrival: boolean;
    /** 0 to 100, null when not on a train */
    progress: number | null;
    from?: string;
    to?: string;
    change?: FollowedChange;
    /** the train of a trip the card is about */
    legIndex?: number;
    /** the stored model is older than a fetch should give */
    fetchedAtMillis?: number;
}

function chipOf(leg: Pick<ItineraryLegFollow, 'trainName' | 'trainNumber' | 'trainColor' | 'trainTextColor'>): FollowedChip {
    return { name: leg.trainName, number: leg.trainNumber, color: leg.trainColor, textColor: leg.trainTextColor };
}

export function changeStateOf(minutes: number, scheduledMinutes: number, nextCancelled: boolean): ChangeState {
    if (nextCancelled) {
        return 'cancelled';
    }
    if (minutes <= 0) {
        return 'missed';
    }
    return minutes < Math.min(scheduledMinutes, RISKY_BELOW) ? 'risk' : 'ok';
}

/** The change between the train `index` of a trip and the next one. */
export function changeAfter(follow: ItineraryFollow, model: ItineraryModel, index: number): FollowedChange | undefined {
    const next = follow.legs[index + 1];
    const leg = model.legs[index];
    const nextLeg = model.legs[index + 1];
    if (!next || !leg || !nextLeg) {
        return undefined;
    }
    const connection = model.connections[index];
    const minutes = connection?.minutes ?? 60;
    const scheduledMinutes = connection?.scheduledMinutes ?? minutes;
    return {
        station: follow.legs[index].to,
        arriveMillis: leg.arrivalMillis,
        arriveTrack: leg.arrivalTrack,
        leaveMillis: nextLeg.departureMillis,
        leaveTrack: nextLeg.track,
        leaveTrackWas: nextLeg.trackWas,
        minutes,
        scheduledMinutes,
        state: changeStateOf(minutes, scheduledMinutes, !!nextLeg.cancelled),
        next: chipOf(next),
        arrivalDelay: Math.round((leg.arrivalMillis - leg.scheduledArrivalMillis) / MINUTE)
    };
}

function worstStatus(delayStatus: TrainFollowStatus, change: ChangeState | undefined): TrainFollowStatus {
    if (change === 'missed' || change === 'cancelled') {
        return 'veryLate';
    }
    return change === 'risk' && delayStatus === 'ok' ? 'late' : delayStatus;
}

function itineraryCard(follow: ItineraryFollow, model: ItineraryModel | undefined, now: number): FollowedCard | undefined {
    const count = Math.min(follow.legs.length, model?.legs.length ?? 0);
    if (!model || !count) {
        return undefined;
    }
    const current = model.legs.slice(0, count).findIndex((leg) => leg.arrivalMillis > now);
    const currentIndex = current === -1 ? count - 1 : current;
    // the change before this train already failed: the card shows the train we arrived on, and the change that was lost
    const missedBefore = currentIndex > 0 && (model.connections[currentIndex - 1]?.minutes ?? 60) <= 0;
    const shown = missedBefore ? currentIndex - 1 : currentIndex;
    const leg = model.legs[shown];
    const legFollow = follow.legs[shown];
    const waiting = now < leg.departureMillis && !missedBefore;
    const timeMillis = waiting ? leg.departureMillis : leg.arrivalMillis;
    const scheduledMillis = waiting ? leg.scheduledDepartureMillis : leg.scheduledArrivalMillis;
    const delay = Math.round((timeMillis - scheduledMillis) / MINUTE);
    const change = shown + 1 < count ? changeAfter(follow, model, shown) : undefined;
    const arrivedLast = shown === count - 1 && now >= leg.arrivalMillis && !missedBefore;
    const phase: FollowedPhase = missedBefore ? 'changeMissed' : waiting ? 'waiting' : arrivedLast ? 'arrived' : 'onBoard';
    return {
        id: follow.id,
        kind: 'itinerary',
        chips: follow.legs.map(chipOf),
        title: follow.title,
        phase,
        status: leg.cancelled ? 'cancelled' : worstStatus(statusOf(delay, false), change?.state),
        delayMinutes: delay,
        timeMillis,
        scheduledMillis,
        track: waiting ? leg.track : leg.arrivalTrack,
        trackIsArrival: !waiting,
        progress: waiting || leg.cancelled ? null : Math.max(0, Math.min(100, Math.round(((now - leg.departureMillis) * 100) / Math.max(1, leg.arrivalMillis - leg.departureMillis)))),
        from: legFollow.from,
        to: legFollow.to,
        change,
        legIndex: shown,
        fetchedAtMillis: model.fetchedAtMillis
    };
}

function arrivalCard(follow: ArrivalFollow, model: ArrivalModel | undefined, now: number): FollowedCard {
    const timeMillis = model?.timeMillis ?? follow.scheduledArrivalMillis;
    const scheduledMillis = model?.scheduledMillis ?? follow.scheduledArrivalMillis;
    const delay = model ? model.delayMinutes : 0;
    const status = model?.status ?? 'ok';
    const departure = model?.departureMillis;
    return {
        id: follow.id,
        kind: 'arrival',
        chips: [{ name: follow.trainName, number: follow.trainNumber, color: follow.trainColor, textColor: follow.trainTextColor }],
        title: follow.stopName,
        phase: now >= timeMillis ? 'arrived' : departure && now >= departure ? 'onBoard' : 'waiting',
        status,
        delayMinutes: delay,
        timeMillis,
        scheduledMillis,
        track: model?.track,
        trackIsArrival: true,
        progress: departure && timeMillis > departure && status !== 'cancelled' ? Math.max(0, Math.min(100, Math.round(((now - departure) * 100) / (timeMillis - departure)))) : null,
        from: follow.origin,
        to: follow.stopName,
        fetchedAtMillis: model?.fetchedAtMillis
    };
}

const isItineraryModel = (model: TrainModel | undefined): model is ItineraryModel => !!model && 'legs' in model;
const isArrivalModel = (model: TrainModel | undefined): model is ArrivalModel => !!model && !('legs' in model);

/** One card per followed train or trip, in the order they were followed, from the follows and the last model of each. */
export function buildFollowedCards(follows: TrainFollow[], models: Record<string, TrainModel>, now: number): FollowedCard[] {
    return follows.flatMap((follow) => {
        const model = models[follow.id];
        // a trip not fetched yet is drawn from its schedule: the sheet can open while the first fetch still runs
        const card = follow.kind === 'itinerary' ? itineraryCard(follow, isItineraryModel(model) ? model : buildScheduleModel(follow, now), now) : arrivalCard(follow, isArrivalModel(model) ? model : undefined, now);
        return card ? [card] : [];
    });
}

/** The word a card says about the train, the worst thing first. */
export type StatusWord = 'cancelled' | 'lost' | 'changeMissed' | 'changeRisk' | 'arrived' | 'delay' | 'onTime';

export function statusWordOf(card: FollowedCard): StatusWord {
    if (card.status === 'cancelled') {
        return 'cancelled';
    }
    if (card.status === 'lost') {
        return 'lost';
    }
    if (card.phase === 'changeMissed' || card.change?.state === 'missed' || card.change?.state === 'cancelled') {
        return 'changeMissed';
    }
    if (card.change?.state === 'risk') {
        return 'changeRisk';
    }
    if (card.phase === 'arrived') {
        return 'arrived';
    }
    return card.delayMinutes >= RISKY_DELAY ? 'delay' : 'onTime';
}

/** One train of a followed trip, for the page of the trip: its times, its tracks, and the change that follows. */
export interface FollowedLeg {
    tripId: string;
    chip: FollowedChip;
    from: string;
    to: string;
    departureMillis?: number;
    scheduledDepartureMillis?: number;
    arrivalMillis: number;
    scheduledArrivalMillis: number;
    /** where it leaves from */
    track?: string;
    arrivalTrack?: string;
    cancelled?: boolean;
    change?: FollowedChange;
}

export function legRowsOf(follow: TrainFollow, model: TrainModel | undefined): FollowedLeg[] {
    if (follow.kind === 'arrival') {
        const arrival = isArrivalModel(model) ? model : undefined;
        return [
            {
                tripId: follow.tripId,
                chip: { name: follow.trainName, number: follow.trainNumber, color: follow.trainColor, textColor: follow.trainTextColor },
                from: follow.origin ?? '',
                to: follow.stopName,
                departureMillis: arrival?.departureMillis,
                arrivalMillis: arrival?.timeMillis ?? follow.scheduledArrivalMillis,
                scheduledArrivalMillis: arrival?.scheduledMillis ?? follow.scheduledArrivalMillis,
                arrivalTrack: arrival?.track,
                cancelled: arrival?.status === 'cancelled'
            }
        ];
    }
    if (!isItineraryModel(model)) {
        return [];
    }
    return follow.legs.slice(0, model.legs.length).map((leg, index) => ({
        tripId: leg.tripId,
        chip: chipOf(leg),
        from: leg.from,
        to: leg.to,
        departureMillis: model.legs[index].departureMillis,
        scheduledDepartureMillis: model.legs[index].scheduledDepartureMillis,
        arrivalMillis: model.legs[index].arrivalMillis,
        scheduledArrivalMillis: model.legs[index].scheduledArrivalMillis,
        track: model.legs[index].track,
        arrivalTrack: model.legs[index].arrivalTrack,
        cancelled: model.legs[index].cancelled,
        change: changeAfter(follow, model, index)
    }));
}
