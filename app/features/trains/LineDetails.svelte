<script lang="ts">
    // The line page of the transit sheet (COMPONENTS.md, "Sheet with pages"): the stops of the next trip of a line, with the line drawn on the main
    // map above the sheet (`lineOnMap`). A tap on a stop moves the map there and opens its row: the next times and a way to the stop's page.
    import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CollectionView, SnapPosition } from '@nativescript-community/ui-collectionview';
    import { Color, ObservableArray } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount, tick } from 'svelte';
    import Button from '~/components/ui/Button.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import DirectionHeader from '~/features/trains/DirectionHeader.svelte';
    import { latestRequest } from '~/features/trains/latestRequest';
    import { clearLineOnMap, focusStopOnMap, showLineOnMap } from '~/features/trains/lineOnMap';
    import { type StopLine, getNextAtStop } from '~/features/trains/lines';
    import { delayMinutes } from '~/features/trains/stopBoard';
    import StopLineChips from '~/features/trains/StopLineChips.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { type TransitousLeg, type TransitousPlace, transitousService } from '~/features/trains/TransitousService';
    import { formatDuration } from '~/helpers/formatter';
    import { formatTime, lc } from '~/helpers/locale';
    import { onThemeChanged } from '~/helpers/theme';
    import { decompress, onNetworkChanged } from '~/services/NetworkService';
    import { getDistanceSimple } from '~/helpers/geolib';
    import type { MapPos } from '~/utils/geo';
    import { openURL } from '~/utils/ui/index.common';
    import { colors, windowInset } from '~/variables';

    /** the next trips at a stop that its open row shows */
    const NEXT_COUNT = 3;
    // a stop of the line this close to where the page was opened from is the stop it was opened for
    const YOUR_STOP_RADIUS = 50;

    interface Item {
        kind: 'stop';
        id: string;
        name: string;
        lat: number;
        lon: number;
        /** the stop the page was opened for */
        yours: boolean;
        /** the stop the user tapped: its open row follows it */
        expanded: boolean;
        /** when the next trip is at the stop, `HH:mm` */
        time: string | null;
        /** minutes behind the schedule */
        delay: number;
        color: string;
        first: boolean;
        last: boolean;
        /** what makes this stop special for this trip */
        note: string | null;
        skipped: boolean;
    }
    /** what a tapped stop opens, a row of its own under it: a row that changes height is not measured again by the list */
    interface OpenItem {
        kind: 'open';
        stop: Item;
        /** the next times of the line here, null until they are known */
        next: string[] | null;
    }
    type RowItem = Item | OpenItem;
    /** a fact about the trip, in the strip under the header */
    interface Fact {
        icon: string;
        text: string;
        url?: string;
    }

    export let line: StopLine;
    export let position: MapPos = null;
    /** the direction to show, an index of `line.directions` */
    export let directionIndex = 0;
    export let onBack: () => void = null;
    export let onPush: (page: { id: 'line' | 'timetable' | 'stop'; [prop: string]: unknown }) => void = null;

    let { colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceContainerLow, colorError } = $colors;
    $: ({ colorOnSurface, colorOnSurfaceVariant, colorPrimary, colorSurfaceContainerLow, colorError } = $colors);
    $: lineColor = line.color ?? colorPrimary;

    let collectionView: NativeViewElementNode<CollectionView>;
    let loading = false;
    let dataItems: ObservableArray<RowItem> = null;
    let facts: Fact[] = [];
    let noNetworkAndNoData = false;
    let yours: Item = null;
    let expanded: Item = null;
    let openRow: OpenItem = null;
    let origin: string = null;
    let destination: string = null;

    // a stop the trip does not serve: cancelled today, or not a stop of the schedule
    function isSkipped(place: TransitousPlace) {
        return !!place.cancelled || (place.pickupType === 'NOT_ALLOWED' && place.dropoffType === 'NOT_ALLOWED');
    }
    function stopNote(place: TransitousPlace, index: number, count: number) {
        if (isSkipped(place)) {
            return lc('stop_not_served');
        }
        if (place.pickupType === 'NOT_ALLOWED' && index < count - 1) {
            return lc('no_boarding');
        }
        return place.dropoffType === 'NOT_ALLOWED' && index > 0 ? lc('no_alighting') : null;
    }
    function buildFacts(leg: TransitousLeg, stopsCount: number) {
        const result: Fact[] = [];
        if (leg.cancelled) {
            result.push({ icon: 'ph-prohibit', text: lc('cancelled') });
        } else if (leg.realTime) {
            result.push({ icon: 'ph-broadcast', text: lc('live') });
        }
        result.push({ icon: 'ph-timer', text: `${formatDuration(leg.duration)} · ${lc('stops_count', stopsCount)}` });
        if (leg.wheelchairAccessible === 'ACCESSIBLE') {
            result.push({ icon: 'ph-wheelchair', text: lc('wheelchair_accessible') });
        } else if (leg.wheelchairAccessible === 'NOT_ACCESSIBLE') {
            result.push({ icon: 'ph-wheelchair', text: lc('wheelchair_not_accessible') });
        }
        if (leg.bikesAllowed) {
            result.push({ icon: 'ph-bicycle', text: lc('bikes_allowed') });
        }
        if (leg.reservation === 'COMPULSORY') {
            result.push({ icon: 'ph-warning', text: lc('reservation_required') });
        }
        if (leg.agencyName) {
            result.push({ icon: 'ph-buildings', text: leg.agencyName, url: leg.agencyUrl || undefined });
        }
        if (leg.agencyFareUrl) {
            result.push({ icon: 'ph-ticket', text: lc('get_tickets'), url: leg.agencyFareUrl });
        }
        return result;
    }
    function stopOf(item: Item) {
        return { id: item.id, name: item.name, lat: item.lat, lon: item.lon };
    }
    function setItem(item: RowItem) {
        const index = dataItems?.indexOf(item) ?? -1;
        if (index !== -1) {
            dataItems.setItem(index, item);
        }
    }
    function itemTemplateSelector(item: RowItem) {
        return item.kind === 'open' ? 'open' : 'default';
    }

    const requests = latestRequest();

    async function refresh() {
        const isCurrent = requests.start();
        try {
            loading = true;
            const leg = await transitousService.getTrip(line.directions[directionIndex].tripId);
            if (!isCurrent()) {
                return;
            }
            const places = [leg.from, ...(leg.intermediateStops ?? []), leg.to];
            facts = buildFacts(leg, places.length);
            yours = null;
            expanded = null;
            openRow = null;
            const yoursIndex = places.findIndex((place) => line.stopIds.includes(place.stopId) || (position && getDistanceSimple(place, position) < YOUR_STOP_RADIUS));
            const items = places.map<Item>((place, index, array) => {
                const time = place.departure ?? place.arrival;
                const delay = time ? delayMinutes(new Date(time), new Date(place.scheduledDeparture ?? place.scheduledArrival ?? time)) : 0;
                return {
                    kind: 'stop',
                    id: place.stopId,
                    name: place.name,
                    lat: place.lat,
                    lon: place.lon,
                    yours: false,
                    expanded: false,
                    time: time ? formatTime(dayjs(time)) : null,
                    delay,
                    color: lineColor,
                    first: index === 0,
                    last: index === array.length - 1,
                    note: stopNote(place, index, array.length),
                    skipped: isSkipped(place)
                };
            });
            if (yoursIndex !== -1) {
                yours = items[yoursIndex];
                yours.yours = true;
            }
            origin = items[0].name;
            destination = items[items.length - 1].name;
            dataItems = new ObservableArray(items);
            showLineOnMap({
                id: line.id,
                color: lineColor,
                coordinates: decompress(leg.legGeometry.points, leg.legGeometry.precision ?? 6).map(({ lat, lon }) => [lon, lat]),
                stops: items.map(stopOf),
                fit: yoursIndex === -1
            });
            if (yours) {
                focusStopOnMap(stopOf(yours));
                await tick();
                collectionView?.nativeView.scrollToIndex(yoursIndex, false, SnapPosition.START);
            }
            noNetworkAndNoData = false;
        } catch (error) {
            if (!isCurrent()) {
                return;
            }
            if (error instanceof NoNetworkError && !dataItems) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
        }
    }
    function reverseDirection() {
        directionIndex = (directionIndex + 1) % line.directions.length;
        refresh();
    }

    async function loadNext(row: OpenItem) {
        try {
            const departures = await getNextAtStop(line, line.directions[directionIndex].directionId, row.stop.id, new Date(), NEXT_COUNT);
            row.next = departures.map((departure) => formatTime(dayjs(departure.time)));
        } catch (error) {
            row.next = [];
            showError(error);
        }
        setItem(row);
    }
    function closeOpenRow() {
        if (!expanded) {
            return;
        }
        const previous = expanded;
        const rowIndex = dataItems.indexOf(openRow);
        expanded = null;
        openRow = null;
        if (rowIndex !== -1) {
            dataItems.splice(rowIndex, 1);
        }
        previous.expanded = false;
        setItem(previous);
    }
    function toggleStop(item: Item) {
        const wasOpen = expanded === item;
        closeOpenRow();
        if (wasOpen) {
            focusStopOnMap(yours ? stopOf(yours) : null);
            return;
        }
        expanded = item;
        item.expanded = true;
        openRow = { kind: 'open', stop: item, next: null };
        dataItems.splice(dataItems.indexOf(item) + 1, 0, openRow);
        setItem(item);
        focusStopOnMap(stopOf(item));
        loadNext(openRow);
    }
    function showStopPage(item: Item) {
        onPush?.({ id: 'stop', name: item.name, position: { lat: item.lat, lon: item.lon } });
    }
    // the stop the timetable is read at: the one opened, else the one the page is for
    function showTimetable() {
        const stop = expanded ?? yours;
        onPush?.({ id: 'timetable', line, directionIndex, position, stopId: stop?.id ?? line.stopIds[0], stopName: stop?.name ?? null });
    }

    onMount(refresh);
    onDestroy(() => {
        requests.cancel();
        clearLineOnMap();
    });
    onThemeChanged(() => collectionView?.nativeView.refreshVisibleItems());
    onNetworkChanged((connected) => {
        if (connected && noNetworkAndNoData) {
            refresh();
        }
    });
</script>

<gridlayout rows="auto,auto,*,auto">
    <DirectionHeader {line} {onBack} subtitle={origin ? lc('from_stop', origin) : null} swappable={line.directions.length > 1} title={destination ?? line.directions[directionIndex].headsign} onSwap={reverseDirection} />
    <!-- the facts scroll sideways rather than wrap -->
    <scrollview orientation="horizontal" row={1} scrollBarIndicatorVisible={false}>
        <stacklayout class="transit-facts" orientation="horizontal">
            <Button icon="ph-calendar-dots" kind="tonal" label={lc('timetable')} size="small" onTap={showTimetable} />
            {#each facts as fact}
                <Chip icon={fact.icon} label={fact.text} onTap={fact.url ? () => openURL(fact.url) : null} />
            {/each}
        </stacklayout>
    </scrollview>
    <collectionview
        bind:this={collectionView}
        id="scrollView"
        {itemTemplateSelector}
        items={dataItems}
        paddingBottom={8}
        row={2}>
        <Template key="open" let:item>
            <canvasview class="transit-stop-open" backgroundColor={new Color(colorPrimary).setAlpha(24).hex}>
                <line horizontalAlignment="left" startX={32} startY={0} stopX={32} stopY="100%" strokeColor={item.stop.color} strokeWidth={4} visibility={item.stop.last ? 'hidden' : 'visible'} />
                <stacklayout marginLeft={64}>
                    <label class="transit-stop-note" text={lc('next_at_this_stop')} />
                    <stacklayout orientation="horizontal">
                        {#each item.next ?? [] as time}
                            <Chip compact={true} label={time} />
                        {/each}
                        <label class="transit-stop-note" text={lc('no_departures_found')} verticalAlignment="middle" visibility={item.next && !item.next.length ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <Button horizontalAlignment="left" icon="ph-bus" kind="tonal" label={lc('all_departures_here')} marginTop={8} size="small" onTap={() => showStopPage(item.stop)} />
                </stacklayout>
            </canvasview>
        </Template>
        <Template let:item>
            <canvasview
                class="transit-stop"
                backgroundColor={item.yours || item.expanded ? new Color(colorPrimary).setAlpha(24).hex : null}
                columns="*,auto"
                rippleColor={colorPrimary}
                on:tap={() => toggleStop(item)}>
                <line horizontalAlignment="left" startX={32} startY={0} stopX={32} stopY={22} strokeColor={item.color} strokeWidth={4} visibility={item.first ? 'hidden' : 'visible'} />
                <line horizontalAlignment="left" startX={32} startY={22} stopX={32} stopY="100%" strokeColor={item.color} strokeWidth={4} visibility={item.last ? 'hidden' : 'visible'} />
                <circle
                    antiAlias={true}
                    fillColor={item.first || item.last || item.yours || item.expanded ? item.color : colorSurfaceContainerLow}
                    left={32}
                    radius={item.yours || item.expanded ? 9 : 7}
                    strokeColor={item.color}
                    strokeWidth={3}
                    top={22} />
                <stacklayout class="transit-stop-names" marginLeft={64}>
                    <label
                        class="transit-stop-name"
                        color={item.yours || item.expanded ? colorPrimary : item.skipped ? colorOnSurfaceVariant : colorOnSurface}
                        fontWeight={item.yours || item.expanded ? 'bold' : 'normal'}
                        lineBreak="end"
                        maxLines={2}
                        text={item.name}
                        textDecoration={item.skipped ? 'line-through' : 'none'} />
                    <label class="transit-stop-note" color={colorPrimary} text={lc('your_stop')} visibility={item.yours ? 'visible' : 'collapse'} />
                    <StopLineChips excludedId={line.id} position={{ lat: item.lat, lon: item.lon }} stopId={item.id} />
                    <label class="transit-stop-note" text={item.note ?? ''} visibility={item.note ? 'visible' : 'collapse'} />
                </stacklayout>
                <stacklayout class="transit-stop-time" col={1}>
                    <label class="transit-stop-clock" color={item.delay > 0 ? colorError : colorOnSurfaceVariant} horizontalAlignment="right" text={item.time ?? ''} />
                    <label class="transit-stop-delay" color={colorError} horizontalAlignment="right" text={`+${item.delay}`} visibility={item.delay > 0 ? 'visible' : 'collapse'} />
                </stacklayout>
            </canvasview>
        </Template>
    </collectionview>
    <activityindicator busy={loading} row={2} verticalAlignment="middle" visibility={loading && !dataItems ? 'visible' : 'hidden'} />
    {#if noNetworkAndNoData}
        <canvaslabel row={2}>
            <cgroup textAlignment="center" verticalAlignment="middle">
                <cspan fontSize={20} text={lc('no_network')} />
            </cgroup>
        </canvaslabel>
    {/if}
    <TransitousAttribution row={3} />
</gridlayout>
