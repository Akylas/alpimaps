<script lang="ts">
    // The Following page of the transit sheet: one card per followed train or trip (at most 3), a dashed row while there is room for one more.
    // The widget and the notifications show the same cards.
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy } from 'svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import FollowedCardView from '~/features/trains/FollowedCardView.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { buildFollowedCards } from '~/features/trains/followed';
    import { replanFromChange, showTrainPage } from '~/features/trains/followedActions';
    import { followTicketTrip, pickPassFiles } from '~/features/trains/tickets/ticketImport';
    import { seatLineOf } from '~/features/trains/tickets/ticketLabels';
    import { groupTrips, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { legsForFollow, tripsWithFollows } from '~/features/trains/tickets/ticketPager';
    import { showTicketsPage } from '~/features/trains/tickets/ticketActions';
    import { ticketService } from '~/features/trains/tickets/ticketService';
    import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
    import { MAX_FOLLOWS } from '~/features/trains/trainFollow';
    import { lc } from '~/helpers/locale';
    import { showSnack } from '~/utils/ui';
    import { colors } from '~/variables';

    export let onBack: () => void = null;

    const REFRESH_TICK = 20 * 1000;
    const { followed } = trainFollowService;

    $: ({ colorOnSurfaceVariant } = $colors);
    let now = Date.now();
    let refreshing = false;
    const timer = setInterval(() => (now = Date.now()), REFRESH_TICK);
    onDestroy(() => clearInterval(timer));

    $: cards = buildFollowedCards($followed.follows, $followed.models, now);
    $: lastFetch = Math.max(0, ...Object.values($followed.models).map((model) => model.fetchedAtMillis ?? 0));
    $: subtitle = lc('followed_subtitle', $followed.follows.length, MAX_FOLLOWS, lastFetch ? dayjs(lastFetch).format('HH:mm') : '–');

    async function refresh() {
        refreshing = true;
        try {
            await trainFollowService.refreshAll(true);
            now = Date.now();
        } catch (error) {
            showError(error);
        } finally {
            refreshing = false;
        }
    }
    function stop(id: string) {
        trainFollowService.unfollow(id);
        showSnack({ message: lc('train_unfollowed') });
    }
    // ---- the tickets: the seats of each train of a followed trip, and the trips with tickets that are not followed
    const { legs: ticketLegs, showCodes } = ticketService;
    $: upcoming = tripsWithFollows(groupTrips($ticketLegs), $followed.follows).filter((entry) => !entry.followId);
    function ticketsOf(id: string) {
        const follow = $followed.follows.find((candidate) => candidate.id === id);
        return follow?.kind === 'itinerary' ? legsForFollow(follow, $ticketLegs) : [];
    }
    function seatsOf(id: string) {
        const follow = $followed.follows.find((candidate) => candidate.id === id);
        if (follow?.kind !== 'itinerary') {
            return [];
        }
        return follow.legs.flatMap((leg) => {
            const ticket = $ticketLegs.find((candidate) => candidate.tripId === leg.tripId);
            const text = ticket ? seatLineOf(ticket) : '';
            return text ? [{ name: leg.trainName, number: leg.trainNumber, color: leg.trainColor, textColor: leg.trainTextColor, text }] : [];
        });
    }
    /** the train being taken: its ticket is the first page of the pager */
    function openTickets(card: (typeof cards)[number]) {
        const follow = $followed.follows.find((candidate) => candidate.id === card.id);
        const tripId = follow?.kind === 'itinerary' ? follow.legs[card.legIndex ?? 0]?.tripId : undefined;
        showTicketsPage({ followId: card.id, fromList: true, openOn: ticketsOf(card.id).find((leg) => leg.tripId === tripId)?.key }).catch(showError);
    }
    async function replan(id: string, legIndex: number) {
        try {
            const follow = $followed.follows.find((candidate) => candidate.id === id);
            if (follow?.kind === 'itinerary') {
                await replanFromChange(follow, legIndex);
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<gridlayout rows="auto,*,auto">
    <PageHeader icon="phf-bell-ringing" {onBack} {subtitle} title={lc('followed_trains')}>
        <stacklayout col={2} orientation="horizontal">
            {#if trainFollowSupported}
                <RoundButton accessibilityLabel={lc('ticket_add')} icon="ph-file-plus" marginRight={4} onTap={pickPassFiles} size="bar" />
            {/if}
            <RoundButton accessibilityLabel={lc('refresh')} disabled={refreshing} icon="ph-arrows-clockwise" onTap={refresh} size="bar" />
        </stacklayout>
    </PageHeader>
    <scrollview id="scrollView" row={1}>
        <stacklayout>
            {#each cards as card (card.id)}
                <FollowedCardView
                    {card}
                    {now}
                    onDetails={() => showTrainPage(card.id, { fromList: true }).catch(showError)}
                    onReplan={card.legIndex === undefined ? null : () => replan(card.id, card.legIndex)}
                    onStop={() => stop(card.id)}
                    onTickets={ticketsOf(card.id).length ? () => openTickets(card) : null}
                    seats={seatsOf(card.id)} />
            {/each}
            {#if !$followed.follows.length}
                <label class="transit-empty" text={lc('followed_empty')} />
                <label class="transit-sub" marginLeft={32} marginRight={32} text={lc('followed_empty_hint')} textAlignment="center" textWrap={true} />
            {:else if $followed.follows.length < MAX_FOLLOWS}
                <label
                    borderColor={colorOnSurfaceVariant}
                    borderRadius={20}
                    borderWidth={1.5}
                    color={colorOnSurfaceVariant}
                    margin="0 16 12 16"
                    padding={14}
                    text={lc('followed_free_slot')}
                    textAlignment="center" />
            {/if}
            {#if trainFollowSupported}
                {#if upcoming.length}
                    <label class="transit-sub" fontWeight="bold" margin="8 20 4 20" text={lc('ticket_upcoming').toUpperCase()} />
                {/if}
                {#each upcoming as { trip } (trip.legs[0].key)}
                    <stacklayout class="followed-card">
                        <label class="followed-title" lineBreak="end" maxLines={2} text={tripTitle(trip)} />
                        <label
                            class="transit-sub"
                            text={`${dayjs(trip.legs[0].departureMillis).format('ddd D MMM')} · ${dayjs(trip.legs[0].departureMillis).format('HH:mm')} → ${dayjs(legArrivalOf(trip.legs[trip.legs.length - 1])).format('HH:mm')}`} />
                        {#each trip.legs as leg (leg.key)}
                            <stacklayout marginTop={6} orientation="horizontal">
                                <LineChip name={leg.product ?? leg.trainNumber ?? ''} fontSize={11} height={20} marginRight={6} verticalAlignment="middle" />
                                <label
                                    class="transit-sub"
                                    lineBreak="end"
                                    maxLines={1}
                                    text={[leg.trainNumber, `${dayjs(leg.departureMillis).format('HH:mm')} ${leg.from}`, seatLineOf(leg)].filter(Boolean).join(' · ')}
                                    verticalAlignment="middle" />
                            </stacklayout>
                        {/each}
                        <gridlayout columns="*,*" marginTop={12}>
                            <Button
                                icon="ph-qr-code"
                                kind="filled"
                                label={lc('tickets')}
                                marginRight={4}
                                onTap={() => showTicketsPage({ legKeys: trip.legs.map((leg) => leg.key), fromList: true }).catch(showError)} />
                            <Button col={1} icon="ph-bell" kind="tonal" label={lc('ticket_follow')} marginLeft={4} onTap={() => followTicketTrip(trip)} />
                        </gridlayout>
                    </stacklayout>
                {/each}
                <label
                    borderColor={colorOnSurfaceVariant}
                    borderRadius={20}
                    borderWidth={1.5}
                    color={colorOnSurfaceVariant}
                    margin="0 16 12 16"
                    padding={14}
                    text={lc('ticket_add_hint')}
                    textAlignment="center"
                    textWrap={true}
                    on:tap={pickPassFiles} />
                {#if $ticketLegs.length}
                    <gridlayout columns="*,auto" margin="0 20 12 20">
                        <label class="transit-sub" text={lc('ticket_show_codes_widget')} textWrap={true} verticalAlignment="middle" />
                        <switch accessibilityLabel={lc('ticket_show_codes_widget')} checked={$showCodes} col={1} on:checkedChange={(event) => ticketService.setShowCodes(event.value)} />
                    </gridlayout>
                {/if}
            {/if}
        </stacklayout>
    </scrollview>
    <TransitousAttribution live={true} row={2} />
</gridlayout>
