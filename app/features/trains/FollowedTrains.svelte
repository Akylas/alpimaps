<script lang="ts">
    // The Following page of the transit sheet: one card per followed train or trip (at most 3), a dashed row while there is room for one more.
    // The widget and the notifications show the same cards.
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import FollowedCardView from '~/features/trains/FollowedCardView.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { buildFollowedCards } from '~/features/trains/followed';
    import { replanFromChange, showTrainPage } from '~/features/trains/followedActions';
    import { groupByDay, tripKeyOf } from '~/features/trains/tickets/importSelection';
    import { followTicketTrip, pickPassFiles } from '~/features/trains/tickets/ticketImport';
    import { seatLineOf } from '~/features/trains/tickets/ticketLabels';
    import { groupTrips, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { legsForFollow, tripsWithFollows } from '~/features/trains/tickets/ticketPager';
    import { showTicketsPage } from '~/features/trains/tickets/ticketActions';
    import { ticketService } from '~/features/trains/tickets/ticketService';
    import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
    import { MAX_FOLLOWS } from '~/features/trains/trainFollow';
    import { formatDuration } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { showSnack } from '~/utils/ui';
    import { colors, fonts } from '~/variables';

    export let onBack: () => void = null;

    const REFRESH_TICK = 20 * 1000;
    const { followed, hiddenNotifications } = trainFollowService;

    $: ({ colorOnSurfaceVariant } = $colors);
    let now = Date.now();
    let refreshing = false;
    const timer = setInterval(() => (now = Date.now()), REFRESH_TICK);
    onDestroy(() => clearInterval(timer));
    // a notification swiped away changed the store with no JS running
    onMount(() => trainFollowSupported && trainFollowService.syncFollowedIds());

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
    // everything under the day it starts: the followed trips, and the tickets not followed (some with a follow armed for the day before)
    function startOfFollow(id: string) {
        const follow = $followed.follows.find((candidate) => candidate.id === id);
        return follow?.kind === 'itinerary' ? follow.legs[0].scheduledDepartureMillis : (follow?.scheduledArrivalMillis ?? now);
    }
    $: items = [
        ...cards.map((card) => ({ kind: 'follow' as const, key: card.id, start: startOfFollow(card.id), card })),
        ...upcoming.map(({ trip }) => ({ kind: 'ticket' as const, key: tripKeyOf(trip), start: trip.legs[0].departureMillis, trip, armAt: trip.legs[0].followAtMillis }))
    ];
    $: groups = groupByDay(items, (item) => item.start, now);
    const daysAway = (days: number) => (days <= 0 ? lc('ticket_today') : days === 1 ? lc('ticket_tomorrow') : lc('ticket_in_days', days));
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
            {#each groups as group (group.dayMillis)}
                <label class="transit-sub" fontWeight="bold" margin="8 20 4 20" text={`${dayjs(group.dayMillis).format('ddd D MMM')} · ${daysAway(group.daysAway)}`.toUpperCase()} />
                {#each group.items as item (item.key)}
                    {#if item.kind === 'follow'}
                        <FollowedCardView
                            card={item.card}
                            {now}
                            onDetails={() => showTrainPage(item.card.id, { fromList: true }).catch(showError)}
                            onReplan={item.card.legIndex === undefined ? null : () => replan(item.card.id, item.card.legIndex)}
                            onShowNotification={$hiddenNotifications.includes(item.card.id) ? () => trainFollowService.showNotification(item.card.id) : null}
                            onStop={() => stop(item.card.id)}
                            onTickets={ticketsOf(item.card.id).length ? () => openTickets(item.card) : null}
                            seats={seatsOf(item.card.id)} />
                    {:else}
                        <stacklayout class="followed-card">
                            <label class="followed-title" lineBreak="end" maxLines={2} text={tripTitle(item.trip)} />
                            <label
                                class="transit-sub"
                                text={[
                                    `${dayjs(item.trip.legs[0].departureMillis).format('HH:mm')} → ${dayjs(legArrivalOf(item.trip.legs[item.trip.legs.length - 1])).format('HH:mm')}`,
                                    formatDuration((legArrivalOf(item.trip.legs[item.trip.legs.length - 1]) - item.trip.legs[0].departureMillis) / 1000),
                                    item.trip.legs.length > 1 ? lc(item.trip.legs.length === 2 ? 'ticket_change_one' : 'ticket_changes_n', item.trip.legs.length - 1) : lc('ticket_direct')
                                ].join(' · ')} />
                            {#each item.trip.legs as leg (leg.key)}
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
                            <label class="transit-sub" color={colorOnSurfaceVariant} marginTop={6}>
                                <span fontFamily={$fonts.ph} text={item.armAt ? 'ph-bell-ringing ' : 'ph-ticket '} />
                                <span text={item.armAt ? lc('ticket_follow_starts', dayjs(item.armAt).format('ddd D MMM · HH:mm')) : lc('ticket_only')} />
                            </label>
                            <gridlayout columns="*,*" marginTop={12}>
                                <Button
                                    icon="ph-qr-code"
                                    kind="filled"
                                    label={lc('tickets')}
                                    marginRight={4}
                                    onTap={() => showTicketsPage({ legKeys: item.trip.legs.map((leg) => leg.key), fromList: true }).catch(showError)} />
                                <Button col={1} icon="ph-bell" kind="tonal" label={lc('ticket_follow')} marginLeft={4} onTap={() => followTicketTrip(item.trip)} />
                            </gridlayout>
                        </stacklayout>
                    {/if}
                {/each}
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
