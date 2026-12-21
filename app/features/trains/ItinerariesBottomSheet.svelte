<script lang="ts">
    // The journeys sheet: the results (one bar per journey, what matters said in words under it) and, once one is picked, that journey in
    // detail. The header is the page's: a back arrow, the title and the actions of the page. A hold on a result opens its menu.
    import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
    import { closeBottomSheet } from '@nativescript-community/ui-bottomsheet/svelte';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { HorizontalPosition, VerticalPosition } from '@nativescript-community/ui-popover';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import { derived } from 'svelte/store';
    import Button from '~/components/ui/Button.svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import SettingsSheet from '~/components/ui/SettingsSheet.svelte';
    import type { MenuAction } from '~/components/ui/menuLayout';
    import { formatDuration } from '~/helpers/formatter';
    import { l, lc } from '~/helpers/locale';
    import { collapseDirectionsPanel, focusItinerary, journeyArriveBy, journeyTime, rememberItinerarySession, showItineraryOnMap, toggleItineraryFollow } from '~/features/trains/itinerary';
    import JourneyBar from '~/features/trains/JourneyBar.svelte';
    import JourneyOptions from '~/features/trains/JourneyOptions.svelte';
    import JourneyTimeline from '~/features/trains/JourneyTimeline.svelte';
    import { type JourneyFacts, changeCount, fastestIndex, journeyFacts } from '~/features/trains/journey';
    import { onNetworkChanged } from '~/services/NetworkService';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
    import { type TransitousItinerary, type TransitousLeg, itineraryTicketUrl, transitousService } from '~/features/trains/TransitousService';
    import { transitHistory } from '~/features/trains/history';
    import { latestRequest } from '~/features/trains/latestRequest';
    import type { MapPos } from '~/utils/geo';
    import { itineraryFollowId } from '~/features/trains/trainFollow';
    import { openURL, showActionMenu } from '~/utils/ui/index.common';
    import { isEInk } from '~/helpers/theme';
    import { TRANSIT_SHEET_HEIGHT_RATIO, reserveTransitSheetRoom } from '~/features/trains/transitSheet';
    import { colors, fonts } from '~/variables';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';

    export let from: { name: string; position: MapPos };
    export let to: { name: string; position: MapPos };
    /** null: now */
    export let time: Date = null;
    export let arriveBy = false;
    /** set when coming back from the map: nothing to fetch again */
    export let initialItineraries: TransitousItinerary[] = null;
    export let initialSelected: TransitousItinerary = null;

    let { colorError, colorPrimary } = $colors;
    $: ({ colorError, colorPrimary } = $colors);

    let loading = false;
    let itineraries: TransitousItinerary[] = initialItineraries;
    let selected: TransitousItinerary = initialSelected;
    let noNetworkAndNoData = false;
    const { followedIds } = trainFollowService;

    // the trains of a trip can be followed on the home screen and in notifications; walking only has none
    function canFollow(itinerary: TransitousItinerary) {
        return trainFollowSupported && !!itineraryFollowId(itinerary);
    }
    function isFollowed(itinerary: TransitousItinerary, followed: string[]) {
        return followed.includes(itineraryFollowId(itinerary));
    }
    function toggleFollow(itinerary: TransitousItinerary) {
        return toggleItineraryFollow(itinerary, `${from.name} → ${to.name}`);
    }

    // `fresh`: the refresh button asks again, whatever is cached
    const requests = latestRequest();

    async function refresh(fresh = false) {
        const isCurrent = requests.start();
        try {
            loading = true;
            const plan = await transitousService.plan({ fresh, from: from.position, to: to.position, time: time ?? undefined, arriveBy });
            if (!isCurrent()) {
                return;
            }
            itineraries = plan.itineraries;
            selected = null;
            remember();
            if (itineraries.length > 0) {
                transitHistory.add({ from: { name: from.name, position: from.position }, to: { name: to.name, position: to.position }, time: time?.toISOString() ?? null, arriveBy });
            }
            noNetworkAndNoData = false;
        } catch (error) {
            if (!isCurrent()) {
                return;
            }
            if (error instanceof NoNetworkError && !itineraries) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
        }
    }
    const releaseRoom = reserveTransitSheetRoom();
    onDestroy(() => {
        requests.cancel();
        releaseRoom();
    });
    onNetworkChanged((connected) => {
        if (connected && noNetworkAndNoData) {
            refresh();
        }
    });
    onMount(() => {
        // the sheet and the map are what the journeys are read on: the planner leaves its room
        collapseDirectionsPanel();
        if (itineraries) {
            remember();
            // back from the map, where only a leg of it may have been left drawn
            if (selected) {
                drawOnMap(selected, false);
            }
        } else {
            refresh();
        }
        // the chips under the title change when it leaves: the results are asked again
        return derived([journeyTime, journeyArriveBy], (values) => values).subscribe(([newTime, newArriveBy]) => {
            if ((newTime?.getTime() ?? null) !== (time?.getTime() ?? null) || newArriveBy !== arriveBy) {
                time = newTime;
                arriveBy = newArriveBy;
                refresh();
            }
        });
    });
    // Android: the system back leaves the journey for the results first
    function handleBack() {
        if (!selected) {
            return false;
        }
        showResults();
        return true;
    }
    function remember() {
        rememberItinerarySession({ from, to, time, arriveBy, itineraries, selected });
    }

    function drawOnMap(itinerary: TransitousItinerary, collapsePanel = true) {
        showItineraryOnMap(itinerary, { title: `${from.name} → ${to.name}`, subtitle: formatDuration(itinerary.duration), collapsePanel });
    }
    function select(itinerary: TransitousItinerary) {
        selected = itinerary;
        remember();
        drawOnMap(itinerary);
    }
    function showResults() {
        selected = null;
        remember();
    }
    async function showItineraryMenu(itinerary: TransitousItinerary, event) {
        try {
            const url = itineraryTicketUrl(itinerary);
            const followed = isFollowed(itinerary, $followedIds);
            const actions: (MenuAction & { id: 'open' | 'map' | 'ticket' | 'follow' })[] = [
                { id: 'open', name: lc('open'), icon: 'ph-list-bullets' },
                { id: 'map', name: lc('show_on_map'), icon: 'ph-path' },
                ...(url ? [{ id: 'ticket' as const, name: lc('get_tickets'), icon: 'ph-ticket' }] : []),
                ...(canFollow(itinerary) ? [{ id: 'follow' as const, name: lc(followed ? 'train_unfollow' : 'train_follow'), icon: followed ? 'ph-bell-slash' : 'ph-bell' }] : [])
            ];
            const option = await showActionMenu(
                { title: `${formatTime(itinerary.startTime)} → ${formatTime(itinerary.endTime)}`, subtitle: summary(itinerary), icon: 'ph-train', actions, bigActions: 3 },
                { anchor: event.object, vertPos: VerticalPosition.BELOW, horizPos: HorizontalPosition.ALIGN_LEFT }
            );
            switch (option?.id) {
                case 'open':
                    select(itinerary);
                    break;
                case 'map':
                    focusItinerary(itinerary, `${from.name} → ${to.name}`, formatDuration(itinerary.duration));
                    break;
                case 'ticket':
                    openTicket(itinerary);
                    break;
                case 'follow':
                    toggleFollow(itinerary);
                    break;
            }
        } catch (error) {
            showError(error);
        }
    }
    function openTicket(itinerary: TransitousItinerary) {
        const url = itineraryTicketUrl(itinerary);
        if (url) {
            openURL(url);
        }
    }
    function formatTime(iso: string) {
        return dayjs(iso).format('HH:mm');
    }
    function changesText(changes: number) {
        return changes === 0 ? l('journey_direct') : changes === 1 ? l('journey_one_change') : l('journey_changes', changes);
    }
    // "1 h 20 · direct": the header of one journey
    function summary(itinerary: TransitousItinerary) {
        return `${formatDuration(itinerary.duration)} · ${changesText(changeCount(itinerary))}`;
    }
    // what is said under the bar, apart from the lateness and the tight change which have their own place
    function metaText(facts: JourneyFacts) {
        return [
            changesText(facts.changes),
            facts.leavesIn === null ? null : facts.leavesIn === 0 ? l('journey_leaves_now') : l('journey_leaves_in', facts.leavesIn),
            facts.track ? l('journey_track', facts.track) : null
        ]
            .filter(Boolean)
            .join(' · ');
    }

    // the facts are read once the results are there, not on every redraw
    $: fastest = fastestIndex(itineraries);
    $: rows = (itineraries ?? []).map((itinerary, index) => ({ itinerary, facts: journeyFacts(itinerary, { now: Date.now(), fastest: index === fastest }) }));
    $: selectedTicketUrl = selected ? itineraryTicketUrl(selected) : undefined;
    $: selectedFollowed = selected ? isFollowed(selected, $followedIds) : false;

    function showLegOnMap(leg: TransitousLeg) {
        focusItinerary({ ...selected, legs: [leg] }, leg.headsign ? `${leg.displayName ?? leg.routeShortName ?? ''} → ${leg.headsign}` : (leg.displayName ?? leg.to.name), formatDuration(leg.duration));
    }
    function showSelectedOnMap() {
        focusItinerary(selected, `${from.name} → ${to.name}`, formatDuration(selected.duration));
    }
</script>

<SettingsSheet heightRatio={TRANSIT_SHEET_HEIGHT_RATIO} onBack={handleBack}>
    <gridlayout class="journey-sheet" rows="auto,auto,*,auto">
        {#if selected}
            <PageHeader subtitle={summary(selected)} title={`${formatTime(selected.startTime)} → ${formatTime(selected.endTime)}`} onBack={showResults}>
                <stacklayout col={2} orientation="horizontal" verticalAlignment="middle">
                    {#if canFollow(selected)}
                        <RoundButton
                            accessibilityLabel={selectedFollowed ? lc('train_unfollow') : lc('train_follow')}
                            icon={selectedFollowed ? 'phf-bell-ringing' : 'ph-bell-ringing'}
                            iconFontFamily={selectedFollowed ? $fonts.phf : $fonts.ph}
                            selected={selectedFollowed}
                            size="bar"
                            onTap={() => toggleFollow(selected)}
                        />
                    {/if}
                    <RoundButton accessibilityLabel={lc('show_on_map')} icon="ph-path" size="bar" onTap={showSelectedOnMap} />
                </stacklayout>
            </PageHeader>
        {:else}
            <PageHeader subtitle={`${from.name} → ${to.name}`} title={lc('journeys')} onBack={() => closeBottomSheet()}>
                <RoundButton accessibilityLabel={lc('refresh')} col={2} icon="ph-arrows-clockwise" size="bar" onTap={() => refresh(true)} />
            </PageHeader>
            <wraplayout class="journey-options" row={1}>
                <JourneyOptions sheet={true} />
            </wraplayout>
        {/if}
        {#if selected}
            <scrollview id="scrollView" row={2}>
                <JourneyTimeline {from} itinerary={selected} onShowLeg={showLegOnMap} {to} />
            </scrollview>
        {:else}
            <collectionview id="scrollView" itemIdGenerator={(item, index) => index} items={rows} row={2}>
                <Template let:item>
                    <gridlayout class="journey-slot">
                        <gridlayout class="journey-row" rows="auto,auto,auto" on:tap={() => select(item.itinerary)} on:longPress={(event) => showItineraryMenu(item.itinerary, event)}>
                            <gridlayout columns="auto,auto,*,auto">
                                <label class="journey-time-big" text={formatTime(item.itinerary.startTime)} />
                                <label class="journey-arrow" col={1} fontFamily={$fonts.ph} text="ph-arrow-right" />
                                <label class="journey-time-big" col={2} text={formatTime(item.itinerary.endTime)} />
                                <label class="journey-duration" col={3} text={formatDuration(item.itinerary.duration)} />
                            </gridlayout>
                            <JourneyBar itinerary={item.itinerary} row={1} />
                            <gridlayout class="journey-facts" columns="*,auto" row={2}>
                                <label lineBreak="end" maxLines={2}>
                                    <span color={isEInk ? null : colorPrimary} fontWeight="bold" text={item.facts.fastest ? lc('journey_fastest') : ''} />
                                    <span text={item.facts.fastest ? ' · ' : ''} />
                                    <span text={metaText(item.facts)} />
                                    <span color={isEInk ? null : colorError} fontWeight="bold" text={item.facts.late ? ' · ' + l('journey_late', item.facts.late) : ''} />
                                </label>
                                <label class="journey-tight" col={1} verticalAlignment="top" visibility={item.facts.tight ? 'visible' : 'collapse'}>
                                    <span fontFamily={$fonts.phf} text="phf-warning " />
                                    <span text={lc('journey_tight')} />
                                </label>
                            </gridlayout>
                        </gridlayout>
                    </gridlayout>
                </Template>
            </collectionview>
        {/if}
        {#if noNetworkAndNoData}
            <canvaslabel row={2}>
                <cgroup textAlignment="center" verticalAlignment="middle">
                    <cspan fontFamily={$fonts.ph} fontSize={50} text="ph-warning-circle" />
                    <cspan fontSize={20} text={'\n' + lc('no_network')} />
                </cgroup>
            </canvaslabel>
        {:else if itineraries && !itineraries.length}
            <label class="journey-empty" horizontalAlignment="center" row={2} text={lc('no_itinerary_found')} verticalAlignment="middle" />
        {/if}
        <stacklayout row={3}>
            {#if selected && selectedTicketUrl}
                <Button horizontalAlignment="stretch" icon="ph-ticket" label={lc('get_tickets')} margin="4 16" onTap={() => openTicket(selected)} />
            {/if}
            <TransitousAttribution />
        </stacklayout>
        <activityindicator busy={true} horizontalAlignment="right" row={2} verticalAlignment="middle" visibility={loading && !itineraries ? 'visible' : 'hidden'} />
    </gridlayout>
</SettingsSheet>
