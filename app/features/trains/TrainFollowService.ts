import { request } from '@nativescript-community/perms';
import { Utils } from '@nativescript/core';
import { writable } from 'svelte/store';
import { addSncfRealtime } from '~/features/trains/SncfRealtimeService';
import type { RealtimeSource } from '~/features/trains/tickets/operators';
import { realtimeOverlay } from '~/features/trains/tickets/realtime';
import { type TransitousItinerary, type TransitousLeg, type TransitousPlace, type TransitousStopTime, transitousService } from '~/features/trains/TransitousService';
import {
    type ArrivalFollow,
    type ItineraryFollow,
    type ItineraryLegFollow,
    type ItineraryModel,
    type ResolvedLeg,
    type TrainFollow,
    type TrainModel,
    arrivalMillisOf,
    buildArrivalFollow,
    buildArrivalModel,
    buildItineraryFollow,
    buildItineraryModel,
    buildLostModel,
    buildScheduleModel,
    expiresAtOf,
    findLegStops,
    findStop,
    followIdOf,
    nextItineraryRefreshAt,
    nextRefreshAt,
    shouldFetch
} from '~/features/trains/trainFollow';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';

export type FollowResult = 'added' | 'exists' | 'full' | 'unavailable';

const RETRY_DELAY = 5 * 60 * 1000;

function store() {
    return akylas.alpi.maps.transit.TrainFollowStore;
}

function context() {
    return Utils.android.getApplicationContext();
}

class TrainFollowService {
    /** for the bells of the boards and of the itineraries */
    readonly followedIds = writable<string[]>([]);
    /** what the Following view draws: the follows and the last model of each */
    readonly followed = writable<{ follows: TrainFollow[]; models: Record<string, TrainModel> }>({ follows: [], models: {} });
    /** the follows whose notification was swiped away: the Following list offers to show it again */
    readonly hiddenNotifications = writable<string[]>([]);
    private refreshing: Promise<void>;

    constructor() {
        if (trainFollowSupported) {
            this.syncFollowedIds();
        }
    }

    private follows(): TrainFollow[] {
        return JSON.parse(store().getFollowsJson(context()));
    }

    private models(): Record<string, TrainModel> {
        return JSON.parse(store().getModelsJson(context()));
    }

    /** reads the store again: a notification swiped away changes it with no JS running */
    syncFollowedIds() {
        this.hiddenNotifications.set(JSON.parse(store().getHiddenNotificationsJson(context())));
        const follows = this.follows();
        this.followedIds.set(follows.map((follow) => follow.id));
        this.followed.set({ follows, models: this.models() });
    }

    followArrival(stopTime: TransitousStopTime, stopName: string) {
        return this.add(buildArrivalFollow(stopTime, stopName, Date.now()));
    }

    /** `realtime`: where the delays of a train come from, by trip, for those whose operator is known (a ticket says it) */
    followItinerary(itinerary: TransitousItinerary, title: string, realtime: Record<string, RealtimeSource> = {}) {
        const follow = buildItineraryFollow(itinerary, title, Date.now());
        return this.add(follow && { ...follow, legs: follow.legs.map((leg) => (realtime[leg.tripId] ? { ...leg, realtime: realtime[leg.tripId] } : leg)) });
    }

    private async add(follow?: TrainFollow): Promise<FollowResult> {
        if (!follow) {
            return 'unavailable';
        }
        // the notification is the follow when no widget is placed: ask once, a refusal still keeps the widget
        await request('notification').catch(() => undefined);
        const result = store().addFollow(context(), JSON.stringify(follow));
        this.syncFollowedIds();
        if (result === store().RESULT_FULL) {
            return 'full';
        }
        if (result === store().RESULT_EXISTS) {
            // following it again brings back a notification that was swiped away
            this.showNotification(follow.id);
            return 'exists';
        }
        // a refresh already running did not see this follow
        await this.refreshing?.catch(() => undefined);
        await this.refreshAll(false);
        return 'added';
    }

    showNotification(id: string) {
        store().setNotificationHidden(context(), id, false);
        this.syncFollowedIds();
    }

    unfollow(id: string) {
        store().removeFollow(context(), id);
        this.syncFollowedIds();
    }

    /** `force`: the user asked, so a fetch happens even when the last one is recent */
    refreshAll(force: boolean) {
        this.refreshing ??= this.doRefreshAll(force).finally(() => {
            this.refreshing = null;
            // a follow asked for far ahead may be due: it starts once this refresh is done (it waits for one itself)
            if (trainFollowSupported) {
                import('~/features/trains/tickets/ticketArming').then((arming) => arming.armDueFollows()).catch((error) => DEV_LOG && console.error('armDueFollows', error));
            }
        });
        return this.refreshing;
    }

    private async fetchArrivalModel(follow: ArrivalFollow, now: number) {
        const leg = await transitousService.getTrip(follow.tripId);
        const stop = leg && findStop(leg, follow);
        if (!stop) {
            return buildLostModel(follow, now);
        }
        // Transitous has no SNCF delays: the same overlay as the boards
        const [withDelay] = await addSncfRealtime(
            [{ place: stop, mode: leg.mode, realTime: leg.realTime, headsign: leg.headsign ?? '', tripId: leg.tripId, tripShortName: follow.tripShortName, cancelled: leg.cancelled }],
            true
        );
        return buildArrivalModel(follow, { ...leg, cancelled: leg.cancelled || withDelay.cancelled }, now, withDelay.place);
    }

    private async resolveLeg(trip: TransitousLeg, leg: ItineraryLegFollow): Promise<ResolvedLeg> {
        const stops = findLegStops(trip, leg);
        const overlay = async (place: TransitousPlace | undefined, arrivals: boolean) => {
            if (!place) {
                return undefined;
            }
            const [withDelay] = await realtimeOverlay(leg.realtime)(
                [{ place, mode: trip.mode, realTime: trip.realTime, headsign: trip.headsign ?? '', tripId: trip.tripId, tripShortName: trip.tripShortName, cancelled: trip.cancelled }],
                arrivals
            );
            return withDelay;
        };
        const [departure, arrival] = await Promise.all([overlay(stops.departure, false), overlay(stops.arrival, true)]);
        return { departure: departure?.place, arrival: arrival?.place, cancelled: stops.cancelled || departure?.cancelled || arrival?.cancelled };
    }

    private async fetchItineraryModel(follow: ItineraryFollow, now: number, previous?: ItineraryModel) {
        const trips = await Promise.allSettled(follow.legs.map((leg) => transitousService.getTrip(leg.tripId)));
        const failed = trips.find((trip) => trip.status === 'rejected');
        // one train unreadable: the others still say something. Nothing readable: try again later
        if (failed && trips.every((trip) => trip.status === 'rejected')) {
            throw failed.reason;
        }
        const resolved = await Promise.all(trips.map((trip, index) => (trip.status === 'fulfilled' && trip.value ? this.resolveLeg(trip.value, follow.legs[index]) : undefined)));
        return buildItineraryModel(follow, resolved, now, previous);
    }

    private async doRefreshAll(force: boolean) {
        const nativeContext = context();
        const models = this.models();
        const now = Date.now();
        let nextAt: number;
        let failed = false;
        const planNext = (at: number | undefined) => {
            if (at !== undefined) {
                nextAt = Math.min(nextAt ?? at, at);
            }
        };
        for (const follow of this.follows()) {
            let model = models[follow.id];
            if (now >= expiresAtOf(follow, model)) {
                store().removeFollow(nativeContext, follow.id);
                continue;
            }
            if (shouldFetch(model?.fetchedAtMillis, now, force)) {
                try {
                    model = follow.kind === 'itinerary' ? await this.fetchItineraryModel(follow, now, model && 'legs' in model ? model : undefined) : await this.fetchArrivalModel(follow, now);
                    store().saveModel(nativeContext, follow.id, JSON.stringify(model));
                } catch (error) {
                    failed = true;
                    DEV_LOG && console.error('TrainFollowService.fetchModel', follow.id, error);
                    if (follow.kind === 'itinerary' && !model) {
                        // the widget draws the trip from its schedule until a fetch works
                        model = buildScheduleModel(follow, now);
                        store().saveModel(nativeContext, follow.id, JSON.stringify(model));
                    }
                }
            }
            if (follow.kind === 'itinerary') {
                planNext(model && 'legs' in model ? nextItineraryRefreshAt(now, model) : undefined);
            } else {
                planNext(nextRefreshAt(now, arrivalMillisOf(follow, model && !('legs' in model) ? model : undefined), expiresAtOf(follow, model)));
            }
        }
        if (trainFollowSupported) {
            // the day a follow asked for far ahead starts is a wake-up too
            planNext(await import('~/features/trains/tickets/ticketArming').then((arming) => arming.nextArmAt()).catch(() => undefined));
        }
        if (failed) {
            nextAt = Math.min(nextAt ?? now + RETRY_DELAY, now + RETRY_DELAY);
        }
        if (nextAt === undefined) {
            akylas.alpi.maps.transit.TrainFollowScheduler.cancel(nativeContext);
        } else {
            akylas.alpi.maps.transit.TrainFollowScheduler.schedule(nativeContext, nextAt);
        }
        this.syncFollowedIds();
    }
}

export const trainFollowService = new TrainFollowService();
