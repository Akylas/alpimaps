import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
import { navigate } from '@shared/utils/svelte/ui';
import { get } from 'svelte/store';
import { showTransitSheet } from '~/features/trains/showTransitSheet';
import { groupTrips } from '~/features/trains/tickets/ticketLegs';
import { legsForFollow } from '~/features/trains/tickets/ticketPager';
import { ticketService } from '~/features/trains/tickets/ticketService';
import { trainFollowService } from '~/features/trains/TrainFollowService';
import { getMapContext } from '~/mapModules/MapModule';

/**
 * The tickets pager, full screen. `legKeys`: the trains of the trip (all the codes, in order); `openOn`: the train to open on, the one being
 * taken when missing. `followId` is a followed trip: its trains are the trip. `fromList`: opened from the Following sheet, which closes for it
 * and comes back when the page is left.
 */
export async function showTicketsPage({ followId, fromList = false, legKeys, openOn }: { followId?: string; fromList?: boolean; legKeys?: string[]; openOn?: string }) {
    const legs = get(ticketService.legs);
    const follow = followId ? get(trainFollowService.followed).follows.find((candidate) => candidate.id === followId) : undefined;
    const keys = legKeys ?? (follow?.kind === 'itinerary' ? legsForFollow(follow, legs).map((leg) => leg.key) : []);
    if (!keys.length) {
        return;
    }
    const TicketsPage = (await import('~/features/trains/tickets/TicketsPage.svelte')).default;
    if (fromList) {
        closeBottomSheet();
    }
    navigate({ page: TicketsPage, props: { legKeys: keys, openOn, onLeave: fromList ? () => showTransitSheet({ id: 'followed' }, getMapContext().getMainPage()) : null } });
}

/** The pager on a train of the tickets, whatever trip it is in: where the widget and the notifications lead. */
export async function showTicketsOfLeg(legKey: string) {
    const trip = groupTrips(get(ticketService.legs)).find((candidate) => candidate.legs.some((leg) => leg.key === legKey));
    if (trip) {
        await showTicketsPage({ legKeys: trip.legs.map((leg) => leg.key), openOn: legKey });
    }
}
