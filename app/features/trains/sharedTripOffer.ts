import { confirm } from '@nativescript-community/ui-dialogs';
import { showError } from '@shared/utils/showError';
import { type SharedTripLeg, resolveSharedLeg } from '~/features/trains/sharedTrip';
import { isTransitLeg } from '~/features/trains/trainFollow';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { lc } from '~/helpers/locale';
import { showSnack } from '~/utils/ui';

function timeOf(date: Date) {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** finds the trains of a shared trip, asks, then follows them. Trains already gone are left out */
export async function offerSharedTrip(legs: SharedTripLeg[]) {
    try {
        const upcoming = legs.filter((leg) => leg.arrival.getTime() > Date.now());
        if (!upcoming.length) {
            showSnack({ message: lc('shared_trip_past') });
            return;
        }
        const resolved = await Promise.allSettled(upcoming.map(resolveSharedLeg));
        const found = upcoming.map((leg, index) => ({ leg, itinerary: resolved[index].status === 'fulfilled' ? resolved[index].value : undefined })).filter((entry) => entry.itinerary);
        if (!found.length) {
            showSnack({ message: lc('shared_trip_not_found') });
            return;
        }
        const message = found
            .map(({ itinerary, leg }) => {
                const trains = itinerary.legs.filter(isTransitLeg).map((transitLeg) => transitLeg.displayName ?? transitLeg.tripShortName);
                return `${trains.join(' + ')}\n${leg.from} ${timeOf(leg.departure)} → ${leg.to} ${timeOf(leg.arrival)}`;
            })
            .join('\n\n');
        if (!(await confirm({ title: lc('shared_trip_follow'), message, okButtonText: lc('train_follow'), cancelButtonText: lc('cancel') }))) {
            return;
        }
        for (const { itinerary, leg } of found) {
            if ((await trainFollowService.followItinerary(itinerary, `${leg.from} → ${leg.to}`)) === 'full') {
                showSnack({ message: lc('train_follow_limit') });
                break;
            }
        }
    } catch (error) {
        showError(error);
    }
}
