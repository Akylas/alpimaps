<script lang="ts">
    // The timetable page of the transit sheet (COMPONENTS.md, "Sheet with pages"). Two views of the same line: the day of the trips at one stop,
    // as a printed timetable (hours down, minutes across), and the whole line (the stops pinned, the next trips sideways).
    import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
    import { Template } from '@nativescript-community/svelte-native/components';
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { CollectionView } from '@nativescript-community/ui-collectionview';
    import { pickDate, pickTime } from '@nativescript-community/ui-datetimepicker';
    import { Color, ObservableArray, ScrollView } from '@nativescript/core';
    import { showError } from '@shared/utils/showError';
    import dayjs, { type Dayjs } from 'dayjs';
    import { onDestroy, onMount, tick } from 'svelte';
    import Button from '~/components/ui/Button.svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import { classes } from '~/components/ui/classes';
    import Segmented from '~/components/ui/Segmented.svelte';
    import DirectionHeader from '~/features/trains/DirectionHeader.svelte';
    import {
        type HourRow,
        type StopLine,
        type StopDeparture,
        TIMESHEET_TRIPS,
        type TimesheetPage,
        type TimesheetStop,
        getLineDayAtStop,
        getLineTimesheet,
        hourRows,
        nextTripIndex
    } from '~/features/trains/lines';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { latestRequest } from '~/features/trains/latestRequest';
    import { formatTime, lc, lu } from '~/helpers/locale';
    import { onNetworkChanged } from '~/services/NetworkService';
    import type { MapPos } from '~/utils/geo';
    import { colors, screenWidthDips } from '~/variables';

    const NAMES_WIDTH = 132;
    const HEADER_HEIGHT = 50;
    const ROW_HEIGHT = 44;

    export let line: StopLine;
    /** the direction to show, an index of `line.directions` */
    export let directionIndex = 0;
    // told by the host with the page, not used here: the stop is `stopId`
    export const position: MapPos = null;
    /** the stop the "at this stop" view is about: the one the page was opened for */
    export let stopId: string = line.stopIds[0] ?? null;
    export let stopName: string = null;
    export let onBack: () => void = null;
    export let onPush: (page: { id: 'line' | 'timetable' | 'stop'; [prop: string]: unknown }) => void = null;

    let { colorPrimary } = $colors;
    $: ({ colorPrimary } = $colors);

    let view: 'stop' | 'line' = stopId ? 'stop' : 'line';
    let currentTime = dayjs().set('s', 0).set('ms', 0);
    let loading = false;
    let noNetworkAndNoData = false;

    // what each view was last asked for: a view is asked again when the day, the time or the direction moved
    let stopKey: string = null;
    let lineKey: string = null;
    let hourItems: ObservableArray<HourRow> = null;
    let hasDepartures = true;
    let hourList: NativeViewElementNode<CollectionView>;
    let gridScroll: NativeViewElementNode<ScrollView>;

    let timesheet: TimesheetPage = null;
    let timelineItems: TimesheetStop[] = null;
    // where the pages before this one started, to go back to them
    let previousStarts: Dayjs[] = [];

    $: directionId = line.directions[directionIndex].directionId;
    $: isToday = currentTime.isSame(dayjs(), 'day');
    $: tripWidth = Math.max(60, (screenWidthDips - NAMES_WIDTH - 8) / TIMESHEET_TRIPS);
    $: destination = timelineItems?.[timelineItems.length - 1]?.name ?? line.directions[directionIndex].headsign;
    $: atStopName = stopName ?? timelineItems?.find(isCurrentStop)?.name ?? null;
    $: viewOptions = [
        { value: 'stop', title: atStopName ? lc('at_stop', atStopName) : lc('at_this_stop') },
        { value: 'line', title: lc('whole_line') }
    ];
    $: startTimes = (timesheet?.trips ?? []).map((_trip, index) => timelineItems?.map((stop) => stop.times[index]).find((cell) => cell)?.time ?? null);
    // the trip to take: by its time at the stop the page is about, by its start otherwise
    $: nextIndex = isToday
        ? nextTripIndex(
              timelineItems?.find(isCurrentStop)?.times.map((cell) => cell?.time ?? null) ?? startTimes,
              Date.now()
          )
        : -1;

    function isCurrentStop(stop: TimesheetStop) {
        return stop.stopId === stopId || line.stopIds.includes(stop.stopId);
    }
    function tint(alpha: number) {
        return new Color(colorPrimary).setAlpha(alpha).hex;
    }

    const dayRequests = latestRequest();
    const timesheetRequests = latestRequest();

    async function fetchDay() {
        const key = `${currentTime.format('YYYY-MM-DD')}:${directionIndex}`;
        if (key === stopKey) {
            return;
        }
        const isCurrent = dayRequests.start();
        try {
            loading = true;
            const departures = await getLineDayAtStop(line, directionId, stopId, currentTime.toDate());
            if (!isCurrent()) {
                return;
            }
            stopKey = key;
            hasDepartures = departures.length > 0;
            showHours(departures);
            noNetworkAndNoData = false;
        } catch (error) {
            if (!isCurrent()) {
                return;
            }
            if (error instanceof NoNetworkError && !hourItems) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
        }
    }
    function showHours(departures: StopDeparture[]) {
        // a day gone is all past, a day to come has no next one
        const today = currentTime.isSame(dayjs(), 'day');
        const now = today ? Date.now() : currentTime.isBefore(dayjs(), 'day') ? Infinity : -Infinity;
        const rows = hourRows(departures, now, today);
        hourItems = new ObservableArray(rows);
    }
    // the hour of the time asked, or the first one of the day
    function hourIndex(rows: ObservableArray<HourRow>, time: Dayjs) {
        if (!rows?.length) {
            return -1;
        }
        let index = 0;
        rows.some((row, rowIndex) => {
            index = rowIndex;
            return row.hour >= time.get('h');
        });
        return index;
    }
    function scrollToHour() {
        const index = hourIndex(hourItems, currentTime);
        if (index >= 0) {
            hourList?.nativeView.scrollToIndex(index, false);
        }
    }

    async function fetchTimesheet(time: Dayjs, scrollToItem = false) {
        const isCurrent = timesheetRequests.start();
        try {
            loading = true;
            const result = await getLineTimesheet(line, directionId, time.toDate());
            if (!isCurrent()) {
                return;
            }
            currentTime = time;
            timesheet = result;
            timelineItems = result.stops;
            lineKey = `${time.valueOf()}:${directionIndex}`;
            noNetworkAndNoData = false;
            if (scrollToItem) {
                await tick();
                const index = timelineItems.findIndex(isCurrentStop);
                // two stops of air above the stop the page is about
                gridScroll?.nativeView.scrollToVerticalOffset(Math.max(0, index - 2) * ROW_HEIGHT, false);
            }
        } catch (error) {
            if (!isCurrent()) {
                return;
            }
            if (error instanceof NoNetworkError && !timelineItems) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
        }
    }
    function load() {
        if (view === 'stop' && stopId) {
            fetchDay();
        } else if (`${currentTime.valueOf()}:${directionIndex}` !== lineKey) {
            fetchTimesheet(currentTime, true);
        }
    }
    function changeView(value: string | number) {
        view = value === 'line' ? 'line' : 'stop';
        load();
    }

    function reverse() {
        if (line.directions.length > 1) {
            directionIndex = (directionIndex + 1) % line.directions.length;
            previousStarts = [];
            // the stop is the one of this way: its name is read again from the timesheet
            stopKey = null;
            lineKey = null;
            timesheet = null;
            timelineItems = null;
            load();
        }
    }
    function getTripTime(item: TimesheetStop, index: number) {
        const cell = item.times[index];
        return cell ? formatTime(dayjs(cell.time)) : '|';
    }

    // a picker answers a date at the start of the day: the time of the page is kept
    async function selectDate() {
        try {
            const date = await pickDate({ date: currentTime.toDate() });
            if (date && !dayjs(date).isSame(currentTime, 'day')) {
                currentTime = dayjs(date).set('h', currentTime.get('h')).set('m', currentTime.get('m'));
                stopKey = null;
                lineKey = null;
                previousStarts = [];
                load();
            }
        } catch (error) {
            showError(error);
        }
    }
    async function selectTime() {
        try {
            const time = await pickTime({ time: currentTime.toDate(), is24Hour: true });
            if (time) {
                currentTime = currentTime.set('h', time.getHours()).set('m', time.getMinutes());
                lineKey = null;
                previousStarts = [];
                if (view === 'stop') {
                    scrollToHour();
                } else {
                    load();
                }
            }
        } catch (error) {
            showError(error);
        }
    }
    function previousDates() {
        const previous = previousStarts.pop();
        if (previous) {
            fetchTimesheet(previous);
        }
    }
    function nextDates() {
        if (timesheet?.nextTime) {
            previousStarts.push(currentTime);
            fetchTimesheet(dayjs(timesheet.nextTime));
        }
    }
    function onSwipe(event: { direction: number }) {
        if (event.direction === 1) {
            previousDates();
        } else if (event.direction === 2) {
            nextDates();
        }
    }

    onNetworkChanged((connected) => {
        if (connected && noNetworkAndNoData) {
            stopKey = null;
            lineKey = null;
            load();
        }
    });
    onMount(() => {
        // the whole line gives the name of the stop when the page was not told it
        if (view === 'stop' && !stopName) {
            fetchTimesheet(currentTime);
        }
        load();
    });
    onDestroy(() => {
        dayRequests.cancel();
        timesheetRequests.cancel();
    });
</script>

<gridlayout rows="auto,auto,auto,*,auto,auto">
    <DirectionHeader {line} {onBack} subtitle={lc('to_stop', destination)} swappable={line.directions.length > 1} title={lc('timetable')} onSwap={reverse} />
    <stacklayout class="transit-chips" orientation="horizontal" row={1}>
        <Chip icon="ph-calendar-blank" label={isToday ? lc('today') : currentTime.format('ddd D MMM')} selected={true} onTap={selectDate} />
        <Chip icon="ph-clock" label={lc('from_time', formatTime(currentTime))} onTap={selectTime} />
    </stacklayout>
    <Segmented class="transit-view" onChange={changeView} options={viewOptions} row={2} value={view} visibility={stopId ? 'visible' : 'collapse'} />
    {#if view === 'stop'}
        <collectionview
            bind:this={hourList}
            id="scrollView"
            initialScrollIndex={hourIndex(hourItems, currentTime)}
            itemIdGenerator={(_item, index) => index}
            items={hourItems}
            paddingBottom={8}
            row={3}
            visibility={noNetworkAndNoData || !hasDepartures ? 'hidden' : 'visible'}>
            <Template let:item>
                <gridlayout class="transit-hour-row" columns="40,*">
                    <label class="transit-hour" text={String(item.hour)} />
                    <wraplayout col={1}>
                        {#each item.times as cell}
                            <label class={classes('transit-minute', cell.state, cell.cancelled && 'cancelled', cell.delay > 0 && !cell.cancelled && 'late')} text={String(cell.minute).padStart(2, '0')} />
                        {/each}
                    </wraplayout>
                </gridlayout>
            </Template>
        </collectionview>
    {:else}
        <scrollview bind:this={gridScroll} id="scrollView" row={3} visibility={noNetworkAndNoData || !timelineItems?.length ? 'hidden' : 'visible'} on:swipe={onSwipe}>
            <gridlayout columns="{NAMES_WIDTH},*">
                <stacklayout>
                    <label class="transit-grid-head" height={HEADER_HEIGHT} text={lc('stops')} />
                    {#each timelineItems ?? [] as stop}
                        <label
                            class="transit-grid-stop"
                            backgroundColor={isCurrentStop(stop) ? tint(24) : null}
                            color={isCurrentStop(stop) ? colorPrimary : null}
                            fontWeight={isCurrentStop(stop) ? 'bold' : 'normal'}
                            height={ROW_HEIGHT}
                            lineBreak="end"
                            maxLines={1}
                            text={stop.name}
                            on:tap={() => onPush?.({ id: 'stop', name: stop.name, position: { lat: stop.lat, lon: stop.lon } })} />
                    {/each}
                </stacklayout>
                <scrollview col={1} orientation="horizontal" scrollBarIndicatorVisible={false}>
                    <stacklayout orientation="horizontal">
                        {#each timesheet?.trips ?? [] as trip, index}
                            <stacklayout width={tripWidth}>
                                <stacklayout backgroundColor={index === nextIndex ? tint(24) : null} height={HEADER_HEIGHT} verticalAlignment="bottom">
                                    <label class="transit-grid-next" height={14} text={index === nextIndex ? lu('next_trip') : ''} />
                                    <label class="transit-grid-start" paddingBottom={6} text={startTimes[index] ? formatTime(dayjs(startTimes[index])) : ''} />
                                </stacklayout>
                                {#each timelineItems ?? [] as stop}
                                    <label
                                        class={classes('transit-grid-trip', stop.times[index]?.delay > 0 && 'late')}
                                        backgroundColor={isCurrentStop(stop) && index === nextIndex ? tint(56) : isCurrentStop(stop) ? tint(24) : index === nextIndex ? tint(24) : null}
                                        height={ROW_HEIGHT}
                                        text={getTripTime(stop, index)} />
                                {/each}
                            </stacklayout>
                        {/each}
                    </stacklayout>
                </scrollview>
            </gridlayout>
        </scrollview>
    {/if}
    <activityindicator busy={loading} row={3} verticalAlignment="middle" visibility={loading ? 'visible' : 'hidden'} />
    {#if noNetworkAndNoData}
        <label class="transit-empty" row={3} text={lc('no_network')} verticalAlignment="middle" />
    {:else if !loading && ((view === 'stop' && !hasDepartures) || (view === 'line' && timelineItems && !timelineItems.length))}
        <label class="transit-empty" row={3} text={lc('no_timesheet_data')} verticalAlignment="middle" />
    {/if}
    <gridlayout class="transit-pager" columns="auto,*,auto" row={4} visibility={view === 'line' && timelineItems?.length ? 'visible' : 'collapse'}>
        <Button icon="ph-caret-left" kind="tonal" label={lc('earlier')} size="small" onTap={previousDates} />
        <label class="transit-sub" col={1} horizontalAlignment="center" text={lc('swipe_sideways')} verticalAlignment="middle" />
        <Button col={2} icon="ph-caret-right" kind="tonal" label={lc('later')} size="small" onTap={nextDates} />
    </gridlayout>
    <TransitousAttribution note={view === 'stop' ? lc('timetable_legend') : null} row={5} />
</gridlayout>
