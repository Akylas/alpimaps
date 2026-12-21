import { ImageSource, Utils } from '@nativescript/core';
import { get, writable } from 'svelte/store';
import { pruneLegs } from '~/features/trains/tickets/importPlan';
import type { TicketCode } from '~/features/trains/tickets/pkpass';
import { type TicketLeg, type TicketTrip, groupTrips } from '~/features/trains/tickets/ticketLegs';
import { legsForFollow } from '~/features/trains/tickets/ticketPager';
import { liveArrivalOf, resolveTicketLeg } from '~/features/trains/tickets/ticketResolve';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { trainFollowSupported } from '~/features/trains/trainFollowSupported';

function native() {
    return akylas.alpi.maps.transit;
}

/**
 * The tickets read from passes, stored next to the follows (`TrainTicketStore.kt`): offline, and readable by the widget and the notifications
 * with the app killed. The app owns what is in it; the widget only reads.
 */
class TicketService {
    readonly legs = writable<TicketLeg[]>([]);
    readonly showCodes = writable(true);

    constructor() {
        if (trainFollowSupported) {
            this.load();
        }
    }

    private load() {
        const context = Utils.android.getApplicationContext();
        this.legs.set(JSON.parse(native().TrainTicketStore.getLegsJson(context)));
        this.showCodes.set(native().TrainTicketStore.getShowCodes(context));
    }

    save(legs: TicketLeg[]) {
        native().TrainTicketStore.saveLegsJson(Utils.android.getApplicationContext(), JSON.stringify(legs));
        this.legs.set(legs);
    }

    /** the tickets of a trip are deleted with it */
    removeTrip(trip: TicketTrip) {
        const keys = new Set(trip.legs.map((leg) => leg.key));
        this.save(get(this.legs).filter((leg) => !keys.has(leg.key)));
    }

    setShowCodes(show: boolean) {
        native().TrainTicketStore.setShowCodes(Utils.android.getApplicationContext(), show);
        this.showCodes.set(show);
    }

    /** a code as an image, black on white, drawn from the pass: no network */
    renderCode(code: TicketCode, size: number) {
        const bitmap = native().TicketCodes.render(code.format, code.message, code.encoding, size);
        return bitmap ? new ImageSource(bitmap) : undefined;
    }

    /**
     * Drops the trips that are over. Before dropping one scheduled to have arrived within the day, the live data says whether the train did
     * arrive (it may be late, with a ticket still needed): the followed trip's last fetch, else a look-up of its last train.
     */
    async prune(now = Date.now()) {
        const stored = get(this.legs);
        if (!stored.length) {
            return;
        }
        const { follows, models } = get(trainFollowService.followed);
        const known = new Map<string, number | null>();
        const fromFollow = (trip: TicketTrip) => {
            const follow = follows.find((candidate) => candidate.kind === 'itinerary' && legsForFollow(candidate, trip.legs).length);
            const model = follow && models[follow.id];
            return model && 'legs' in model && model.fetchedAtMillis ? model.legs[model.legs.length - 1].arrivalMillis : undefined;
        };
        const first = pruneLegs(stored, now, (trip) => fromFollow(trip));
        let { legs } = first;
        if (first.check.length) {
            await Promise.all(
                first.check.map(async (trip) => {
                    const { trip: found } = await resolveTicketLeg(trip.legs[trip.legs.length - 1]);
                    known.set(trip.legs[0].key, liveArrivalOf(found) ?? null);
                })
            );
            legs = pruneLegs(stored, now, (trip) => fromFollow(trip) ?? known.get(trip.legs[0].key)).legs;
        }
        if (legs.length !== stored.length) {
            this.save(legs);
        }
    }

    currentLegs() {
        return get(this.legs);
    }

    trips() {
        return groupTrips(get(this.legs));
    }
}

export const ticketService = new TicketService();
