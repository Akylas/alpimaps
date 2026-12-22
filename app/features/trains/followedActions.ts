import { navigate } from '@shared/utils/svelte/ui';
import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { journeyArriveBy, journeyTime } from '~/features/trains/itinerary';
import { showTransitSheet } from '~/features/trains/showTransitSheet';
import { transitousService } from '~/features/trains/TransitousService';
import { type ItineraryFollow, findLegStops } from '~/features/trains/trainFollow';
import { getMapContext } from '~/mapModules/MapModule';

/** Plans a new journey from the station of a change that failed to where the trip was going. */
export async function replanFromChange(follow: ItineraryFollow, legIndex: number) {
    const leg = follow.legs[legIndex];
    const last = follow.legs[follow.legs.length - 1];
    const [here, end] = await Promise.all([transitousService.getTrip(leg.tripId), transitousService.getTrip(last.tripId)]);
    const from = findLegStops(here, leg).arrival;
    const to = findLegStops(end, last).arrival;
    if (!from || !to) {
        return;
    }
    closeBottomSheet();
    const { directionsPanel } = getMapContext().mapModules;
    directionsPanel.setPlaces(
        [
            { name: from.name, position: { lat: from.lat, lon: from.lon } },
            { name: to.name, position: { lat: to.lat, lon: to.lon } }
        ],
        'journey'
    );
    journeyTime.set(null);
    journeyArriveBy.set(false);
    directionsPanel.computeMode();
}

/** A followed train, or journey, as a page of its own with a map. `fromList`: it was opened from the Following sheet, which closes for it and comes back when the page is left. */
export async function showTrainPage(followId: string, { fromList = false }: { fromList?: boolean } = {}) {
    const TrainPage = (await import('~/features/trains/TrainPage.svelte')).default;
    if (fromList) {
        closeBottomSheet();
    }
    navigate({ page: TrainPage, props: { followId, onLeave: fromList ? () => showTransitSheet({ id: 'followed' }, getMapContext().getMainPage()) : null } });
}
