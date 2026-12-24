<script lang="ts">
    // The tickets of a trip, one page per scannable code (docs/design/redesign-v8, `transit-tickets`): the code on white in every theme with the screen
    // raised to full brightness while the page is open, the train it is for, who it is for, and the coach / seat / class the pass gives. It opens on the code
    // of the train being taken and moves on after the change. A field the pass does not give is not drawn.
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { confirm } from '@nativescript-community/ui-dialogs';
    import type { Pager } from '@nativescript-community/ui-pager';
    import { Screen } from '@nativescript/core';
    import { goBack } from '@shared/utils/svelte/ui';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import AppBar from '~/components/ui/AppBar.svelte';
    import AppBarItem from '~/components/ui/AppBarItem.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import TrackTile from '~/features/trains/TrackTile.svelte';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { legRowsOf } from '~/features/trains/followed';
    import { showTrainPage } from '~/features/trains/followedActions';
    import { raiseBrightness } from '~/features/trains/tickets/brightness';
    import { groupTrips, legArrivalOf, tripTitle } from '~/features/trains/tickets/ticketLegs';
    import { currentPageIndex, pageOfLeg, pagesOf } from '~/features/trains/tickets/ticketPager';
    import { ticketService } from '~/features/trains/tickets/ticketService';
    import { lc } from '~/helpers/locale';
    import { colors, fonts, windowInset } from '~/variables';

    export let legKeys: string[];
    /** the train to open on; the one taken now when missing */
    export let openOn: string = null;
    /** called when the page is left: the list it was opened from comes back */
    export let onLeave: () => void = null;

    const { legs: storedLegs } = ticketService;
    const { followed } = trainFollowService;
    const CODE_SIDE = Math.min(Math.round(Screen.mainScreen.widthDIPs * 0.68), 300);
    const scale = Screen.mainScreen.scale;
    // the overflow menu of the bar, not a button of it
    const popup = { 'android.position': 'popup' };

    $: ({ colorOnSurfaceVariant, colorPrimary } = $colors);
    let now = Date.now();
    const timer = setInterval(() => (now = Date.now()), 30 * 1000);
    let restoreBrightness: () => void;
    onMount(() => (restoreBrightness = raiseBrightness()));
    onDestroy(() => {
        clearInterval(timer);
        restoreBrightness?.();
        onLeave?.();
    });

    $: legs = $storedLegs.filter((leg) => legKeys.includes(leg.key)).sort((first, second) => first.departureMillis - second.departureMillis);
    $: pages = pagesOf(legs);
    $: trip = legs.length ? groupTrips(legs)[0] : null;
    $: travellers = Math.max(0, ...legs.map((leg) => leg.codes.reduce((sum, entry) => sum + entry.travellers.length, 0)));
    $: currentLeg = pages[currentPageIndex(pages, now)]?.leg;

    // the pager opens on a page once; after that it is the pager that moves, and `selectedPage` only follows (a prop bound both ways fought the swipe)
    let selectedPage: number = null;
    let startPage = 0;
    let pager: NativeViewElementNode<Pager>;
    $: if (selectedPage === null && pages.length) {
        const wanted = openOn ? pageOfLeg(pages, openOn) : -1;
        startPage = wanted >= 0 ? wanted : currentPageIndex(pages, now);
        selectedPage = startPage;
    }
    $: page = pages[selectedPage ?? 0];
    $: items = pages.map((candidate, index) => ({ ...candidate, index }));
    function onSelected(event: { object: { selectedIndex: number } }) {
        selectedPage = event.object.selectedIndex;
    }
    function goToPage(index: number) {
        if (pager?.nativeView && index >= 0) {
            pager.nativeView.selectedIndex = index;
        }
    }

    const clock = (millis: number) => dayjs(millis).format('HH:mm');
    const formatName = (format: string) => lc(`ticket_format_${format}`);
    const firstName = (name: string) => name.split(' ')[0];
    function codeImage(entry: (typeof pages)[number]['entry']) {
        return ticketService.renderCode(entry.code, Math.round(CODE_SIDE * scale));
    }

    // a train of the trip, with the live words of the followed trip when it is followed
    $: follow = $followed.follows.find((candidate) => candidate.kind === 'itinerary' && candidate.legs.some((followLeg) => legs.some((leg) => leg.tripId && leg.tripId === followLeg.tripId)));
    $: liveRows = follow ? legRowsOf(follow, $followed.models[follow.id]) : [];
    function liveLine(leg: (typeof legs)[number]) {
        const row = leg.tripId ? liveRows.find((candidate) => candidate.tripId === leg.tripId) : undefined;
        const delay = row?.departureMillis && row.scheduledDepartureMillis ? Math.round((row.departureMillis - row.scheduledDepartureMillis) / 60000) : 0;
        return [
            [leg.product, leg.trainNumber].filter(Boolean).join(' '),
            row?.track ? `${lc('followed_track')} ${row.track}` : '',
            row?.cancelled ? lc('cancelled') : row ? (delay >= 2 ? lc('train_late', delay) : lc('followed_on_time')) : ''
        ]
            .filter(Boolean)
            .join(' · ');
    }
    $: tripPageId = follow?.id;
    // the first page of each train, for the chips
    $: pills = legs.map((leg, index) => ({ leg, index, page: pageOfLeg(pages, leg.key) }));

    // a code per traveller: chips to jump between them
    $: travellerChips =
        page && page.leg.codes.length > 1 && page.leg.codes.every((entry) => entry.travellers.length === 1)
            ? page.leg.codes.map((entry, index) => ({ index, name: entry.travellers[0].name ?? `${index + 1}`, page: pageOfLeg(pages, page.leg.key) + index }))
            : [];

    async function remove() {
        if (trip && (await confirm({ title: lc('ticket_remove'), message: lc('ticket_remove_confirm', tripTitle(trip)), okButtonText: lc('delete'), cancelButtonText: lc('cancel') }))) {
            ticketService.removeTrip(trip);
            goBack();
        }
    }
</script>

<appPage backgroundColor={$colors.colorCanvas}>
    <AppBar>
        <stacklayout horizontalAlignment={__ANDROID__ ? 'left' : 'center'} verticalAlignment="middle">
            <label class="ui-bar-title" lineBreak="end" maxLines={1} text={lc('tickets')} />
            <label
                class="ui-bar-subtitle"
                lineBreak="middle"
                maxLines={1}
                text={trip
                    ? [
                          tripTitle(trip).length <= 30 ? tripTitle(trip) : '',
                          dayjs(trip.legs[0].departureMillis).format('ddd D MMM'),
                          lc(travellers === 1 ? 'ticket_traveller_one' : 'ticket_travellers_n', travellers)
                      ]
                          .filter(Boolean)
                          .join(' · ')
                    : ''} />
        </stacklayout>
        <AppBarItem {...popup} icon="res://ph_x" label={lc('ticket_remove')} onTap={remove} />
    </AppBar>
    <gridlayout rows="auto,*,auto">
        <!-- one tonal chip per train, as wide as the others: the page margin on both sides -->
        <gridlayout columns={pills.length > 3 ? pills.map(() => 'auto').join(',') : pills.map(() => '*').join(',')} margin="8 16 0 16" row={0}>
            {#each pills as pill (pill.leg.key)}
                <gridlayout
                    class={page?.leg.key === pill.leg.key ? 'ticket-leg selected' : 'ticket-leg'}
                    accessibilityLabel={`${pill.index + 1}. ${pill.leg.product ?? ''} ${pill.leg.trainNumber ?? ''} ${pill.leg.from} ${pill.leg.to}`}
                    col={pill.index}
                    rows="auto,auto"
                    on:tap={() => goToPage(pill.page)}>
                    <stacklayout orientation="horizontal">
                        <label
                            class={page?.leg.key === pill.leg.key ? 'ticket-leg-title on' : 'ticket-leg-title'}
                            lineBreak="end"
                            maxLines={1}
                            text={`${pill.index + 1} · ${[pill.leg.product, pill.leg.trainNumber].filter(Boolean).join(' ')}`} />
                        {#if currentLeg?.key === pill.leg.key}
                            <label class={page?.leg.key === pill.leg.key ? 'ticket-leg-now on' : 'ticket-leg-now'} text={lc('ticket_now')} verticalAlignment="middle" />
                        {/if}
                    </stacklayout>
                    <label class={page?.leg.key === pill.leg.key ? 'ticket-leg-route on' : 'ticket-leg-route'} lineBreak="end" maxLines={1} row={1} text={`${pill.leg.from} → ${pill.leg.to}`} />
                </gridlayout>
            {/each}
        </gridlayout>
        {#if items.length}
            <pager bind:this={pager} disableAnimation={false} {items} row={1} selectedIndex={startPage} on:selectedIndexChange={onSelected}>
                <Template let:item>
                    {@const image = codeImage(item.entry)}
                    <scrollview>
                        <stacklayout horizontalAlignment="stretch" padding="12 16 16 16">
                            <gridlayout backgroundColor="#ffffff" borderRadius={28} horizontalAlignment="center" padding={14}>
                                {#if image}
                                    <image
                                        accessibilityLabel={`${formatName(item.entry.code.format)} ${item.leg.from} ${item.leg.to}`}
                                        height={image.height / scale}
                                        horizontalAlignment="center"
                                        src={image}
                                        stretch="none"
                                        width={image.width / scale} />
                                {:else}
                                    <label color="#000000" height={CODE_SIDE} text={lc('ticket_code_failed')} textAlignment="center" textWrap={true} verticalAlignment="middle" width={CODE_SIDE} />
                                {/if}
                            </gridlayout>
                            <label class="transit-sub" horizontalAlignment="center" marginTop={8} textAlignment="center">
                                <span fontWeight="bold" text={item.leg.reference ? `${item.leg.reference}  ·  ` : ''} />
                                <span text={`${formatName(item.entry.code.format)}  ·  `} />
                                <span fontFamily={$fonts.ph} text="ph-sun " />
                                <span text={lc('ticket_full_brightness')} />
                            </label>
                            <gridlayout columns="auto,*,auto" marginTop={12}>
                                <LineChip name={item.leg.product ?? item.leg.trainNumber ?? ''} fontSize={13} height={26} marginRight={10} mode="HIGHSPEED_RAIL" verticalAlignment="top" />
                                <stacklayout col={1} verticalAlignment="middle">
                                    <label
                                        class="followed-title"
                                        fontSize={16}
                                        text={`${clock(item.leg.departureMillis)} ${item.leg.from} → ${clock(legArrivalOf(item.leg))} ${item.leg.to}`}
                                        textWrap={true} />
                                    <label class="transit-sub" text={liveLine(item.leg)} textWrap={true} />
                                </stacklayout>
                                {#if tripPageId}
                                    <label
                                        accessibilityLabel={lc('followed_details')}
                                        col={2}
                                        color={colorOnSurfaceVariant}
                                        fontFamily={$fonts.ph}
                                        fontSize={22}
                                        padding="8 0 8 8"
                                        text="ph-caret-right"
                                        verticalAlignment="middle"
                                        on:tap={() => showTrainPage(tripPageId)} />
                                {/if}
                            </gridlayout>
                            {#if item.entry.travellers.length > 1}
                                <label class="followed-title" fontSize={15} marginTop={14} text={lc('ticket_one_code_for', item.entry.travellers.length)} />
                                {#each item.entry.travellers as traveller}
                                    <gridlayout class="ticket-traveller" columns="*,auto,auto">
                                        <label class="ticket-traveller-name" text={traveller.name ?? ''} verticalAlignment="middle" />
                                        {#if traveller.coach}
                                            <label class="ticket-small" col={1} marginRight={14} verticalAlignment="middle">
                                                <span class="ticket-small-caption" text={`${lc('ticket_coach').toUpperCase()} `} />
                                                <span class="ticket-small-value" text={traveller.coach} />
                                            </label>
                                        {/if}
                                        {#if traveller.seat}
                                            <label class="ticket-small" col={2} verticalAlignment="middle">
                                                <span class="ticket-small-caption" text={`${lc('ticket_seat').toUpperCase()} `} />
                                                <span class="ticket-small-value" text={traveller.seat} />
                                            </label>
                                        {/if}
                                    </gridlayout>
                                {/each}
                            {:else if item.entry.travellers[0]}
                                {@const traveller = item.entry.travellers[0]}
                                {#if travellerChips.length}
                                    <stacklayout horizontalAlignment="center" marginTop={12} orientation="horizontal">
                                        {#each travellerChips as chip (chip.index)}
                                            <Chip
                                                accessibilityLabel={chip.name}
                                                icon="ph-user"
                                                label={firstName(chip.name)}
                                                onTap={() => goToPage(chip.page)}
                                                selected={chip.index === item.codeIndex} />
                                        {/each}
                                    </stacklayout>
                                {/if}
                                <!-- only what the pass tells: a tile for a coach, a seat or a class it does not give would say nothing -->
                                {#if traveller.coach || traveller.seat || traveller.travelClass}
                                    <stacklayout horizontalAlignment="center" marginTop={10} orientation="horizontal">
                                        {#if traveller.coach}
                                            <TrackTile caption={lc('ticket_coach')} height={72} margin="0 5 0 5" value={traveller.coach} width={72} />
                                        {/if}
                                        {#if traveller.seat}
                                            <TrackTile caption={lc('ticket_seat')} height={72} margin="0 5 0 5" value={traveller.seat} width={72} />
                                        {/if}
                                        {#if traveller.travelClass}
                                            <TrackTile caption={lc('ticket_class')} height={72} margin="0 5 0 5" value={traveller.travelClass} width={72} />
                                        {/if}
                                    </stacklayout>
                                {/if}
                                {#if traveller.name}
                                    <label class="transit-sub" horizontalAlignment="center" marginTop={8} text={traveller.name} />
                                {/if}
                            {/if}
                        </stacklayout>
                    </scrollview>
                </Template>
            </pager>
        {/if}
        <stacklayout padding="0 16 {8 + (__ANDROID__ ? $windowInset.bottom : 0)} 16" row={2}>
            <stacklayout horizontalAlignment="center" orientation="horizontal">
                {#each pages as dot, dotIndex}
                    <stacklayout
                        accessibilityLabel={`${dotIndex + 1} / ${pages.length}`}
                        backgroundColor={dotIndex === (selectedPage ?? 0) ? colorPrimary : colorOnSurfaceVariant}
                        borderRadius={4}
                        height={8}
                        margin="0 4 0 4"
                        opacity={dotIndex === (selectedPage ?? 0) ? 1 : 0.4}
                        width={dotIndex === (selectedPage ?? 0) ? 24 : 8}
                        on:tap={() => goToPage(dotIndex)} />
                {/each}
            </stacklayout>
            <label class="transit-sub" horizontalAlignment="center" marginTop={8} text={lc('ticket_swipe_hint')} />
        </stacklayout>
    </gridlayout>
</appPage>
