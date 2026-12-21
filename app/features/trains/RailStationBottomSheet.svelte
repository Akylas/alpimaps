<script lang="ts">
    // The station page of the transit sheet (train): you plan around a train, so the clock leads, "in n min" under it when it is soon, `+n` when
    // it is late. The track is a tile you can read from a distance. A train that runs live has the live dot, one of the timetable none.
    import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import Segmented from '~/components/ui/Segmented.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import FollowingRow from '~/features/trains/FollowingRow.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { showRailTrip } from '~/features/trains/rail';
    import { stationStatus, delayText } from '~/features/trains/stopBoard';
    import { type TransitousStop, type TransitousStopTime, splitTrainName, transitousService } from '~/features/trains/TransitousService';
    import { trainFollowService } from '~/features/trains/TrainFollowService';
    import { trainFollowSupported } from '~/features/trains/trainFollowSupported';
    import { followIdOf } from '~/features/trains/trainFollow';
    import { latestRequest } from '~/features/trains/latestRequest';
    import { lc } from '~/helpers/locale';
    import { onNetworkChanged } from '~/services/NetworkService';
    import type { TransitPage } from '~/features/trains/transitSheet';
    import type { MapPos } from '~/utils/geo';
    import { showSnack } from '~/utils/ui';
    import { colors, fonts } from '~/variables';

    export let position: MapPos;
    export let name: string;
    export let onBack: () => void = null;
    export let onPush: (page: TransitPage) => void;

    // a board that is minutes old is wrong: keep it live while the sheet is open
    const REFRESH_INTERVAL = 60 * 1000;

    let { colorPrimary } = $colors;
    $: ({ colorPrimary } = $colors);

    /** the tab: set when coming back from the map */
    export let arrivals = false;
    let loading = false;
    let stops: TransitousStop[] = null;
    let times: TransitousStopTime[] = null;
    let now = Date.now();
    let updated = '';
    let noNetworkAndNoData = false;
    let refreshTimer: ReturnType<typeof setInterval>;
    const { followedIds } = trainFollowService;
    // the widget follows an arrival, so departures have nothing to follow
    $: showBell = arrivals && trainFollowSupported;

    const requests = latestRequest();

    // `fresh`: the refresh button asks again, the timer takes what was fetched less than 30 seconds ago
    // `silent`: the timer keeps the board it has when it fails
    async function refresh(fresh = false, silent = false) {
        const isCurrent = requests.start();
        try {
            loading = true;
            stops ??= await transitousService.findRailStops(position);
            const newTimes = stops.length ? await transitousService.getStationTimes(stops, { arrivals, fresh }) : [];
            if (!isCurrent()) {
                return;
            }
            times = newTimes;
            now = Date.now();
            updated = dayjs(now).format('HH:mm');
            noNetworkAndNoData = false;
        } catch (error) {
            if (!isCurrent() || silent) {
                return;
            }
            if (error instanceof NoNetworkError && !times) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
        }
    }
    async function toggleFollow(stopTime: TransitousStopTime) {
        try {
            if ($followedIds.includes(followIdOf(stopTime))) {
                trainFollowService.unfollow(followIdOf(stopTime));
            } else if ((await trainFollowService.followArrival(stopTime, name)) === 'full') {
                showSnack({ message: lc('train_follow_limit') });
            }
        } catch (error) {
            showError(error);
        }
    }
    function selectBoard(value: string | number) {
        const showArrivals = value === 'arrivals';
        if (arrivals !== showArrivals) {
            arrivals = showArrivals;
            times = null;
            refresh();
        }
    }
    onNetworkChanged((connected) => {
        if (connected && noNetworkAndNoData) {
            refresh();
        }
    });
    onMount(() => {
        refresh();
        refreshTimer = setInterval(() => !loading && refresh(false, true), REFRESH_INTERVAL);
    });
    onDestroy(() => {
        clearInterval(refreshTimer);
        requests.cancel();
    });

    function actualTime(stopTime: TransitousStopTime) {
        return arrivals ? (stopTime.place.arrival ?? stopTime.place.departure) : (stopTime.place.departure ?? stopTime.place.arrival);
    }
    function scheduledTime(stopTime: TransitousStopTime) {
        return arrivals ? (stopTime.place.scheduledArrival ?? stopTime.place.scheduledDeparture) : (stopTime.place.scheduledDeparture ?? stopTime.place.scheduledArrival);
    }
    // the chip says what kind of train it is, the number goes with the operator under the destination
    // "TER 96601" is a product and a number; a coach also has its line (K21): a chip for each, the feed's colour is the line's
    function trainParts(stopTime: TransitousStopTime) {
        const { number, product } = splitTrainName(stopTime.displayName || stopTime.routeShortName);
        const line = stopTime.routeShortName;
        const lineChip = {
            name: line || product || stopTime.mode,
            color: stopTime.routeColor ? `#${stopTime.routeColor}` : null,
            textColor: stopTime.routeTextColor ? `#${stopTime.routeTextColor}` : null
        };
        const chips = line && product && product !== line ? [{ name: product, color: null, textColor: null }, lineChip] : [lineChip];
        return { chips, number: stopTime.tripShortName || number };
    }
    function otherEnd(stopTime: TransitousStopTime) {
        const end = (arrivals ? stopTime.tripFrom?.name : stopTime.headsign || stopTime.tripTo?.name) || '';
        // `lc` capitalizes the first letter: "from" stays small under a clock
        const text = arrivals && end ? lc('transit_from', end) : end;
        return arrivals && end ? text.charAt(0).toLowerCase() + text.slice(1) : text;
    }
    function toItem(stopTime: TransitousStopTime, followed: string[]) {
        const status = stationStatus({ time: new Date(actualTime(stopTime)), scheduled: new Date(scheduledTime(stopTime)), cancelled: stopTime.cancelled }, now);
        const { chips, number } = trainParts(stopTime);
        return {
            stopTime,
            clock: dayjs(actualTime(stopTime)).format('HH:mm'),
            cancelled: status.kind === 'cancelled',
            late: status.kind === 'late' ? delayText(status.minutes) : '',
            soon: status.kind === 'soon' ? lc('in_minutes', status.minutes).toLowerCase() : '',
            destination: otherEnd(stopTime),
            chips,
            detail: [number, stopTime.agencyName].filter(Boolean).join(' · '),
            live: stopTime.realTime && status.kind !== 'cancelled',
            track: stopTime.place.track || '—',
            followed: followed.includes(followIdOf(stopTime))
        };
    }
    $: items = times?.map((stopTime) => toItem(stopTime, $followedIds));
    $: anyRealTime = !!times?.some((stopTime) => stopTime.realTime);
    $: footer = !times?.length ? null : showBell ? lc('transit_follow_hint') : anyRealTime ? lc('transit_live_legend') : lc('transit_timetable_only');
</script>

<gridlayout rows="auto,auto,*,auto">
    <PageHeader {onBack} icon="phf-train" subtitle={lc('transit_station_subtitle', updated)} title={name}>
        <RoundButton accessibilityLabel={lc('refresh')} col={2} icon="ph-arrows-clockwise" size="bar" onTap={() => refresh(true)} />
    </PageHeader>
    <Segmented
        marginBottom={8}
        marginLeft={16}
        marginRight={16}
        onChange={selectBoard}
        options={[
            { value: 'departures', title: lc('transit_departures'), icon: 'ph-arrow-up-right' },
            { value: 'arrivals', title: lc('transit_arrivals'), icon: 'ph-arrow-down-left' }
        ]}
        row={1}
        value={arrivals ? 'arrivals' : 'departures'} />
    <collectionview id="scrollView" itemIdGenerator={(item, index) => index} {items} row={2}>
        <Template let:item>
            <gridlayout class="transit-train" columns={showBell ? '76,*,auto,auto' : '76,*,auto'} rippleColor={colorPrimary} on:tap={() => showRailTrip(item.stopTime, { arrivals, position, stationName: name })}>
                <stacklayout verticalAlignment="middle">
                    <label class={item.cancelled ? 'transit-train-time cancelled' : 'transit-train-time'} text={item.clock} />
                    <label class="transit-cancelled" marginTop={3} text={lc('cancelled')} visibility={item.cancelled ? 'visible' : 'collapse'} />
                    <label class="transit-late" horizontalAlignment="left" marginTop={3} text={item.late} visibility={item.late ? 'visible' : 'collapse'} />
                    <label class="transit-sub" marginTop={3} text={item.soon} visibility={item.soon ? 'visible' : 'collapse'} />
                </stacklayout>
                <stacklayout col={1} marginLeft={12} verticalAlignment="middle">
                    <label class={item.cancelled ? 'transit-train-dest cancelled' : 'transit-train-dest'} lineBreak="end" maxLines={1} text={item.destination} />
                    <stacklayout marginTop={3} opacity={item.cancelled ? 0.6 : 1} orientation="horizontal">
                        {#each item.chips as chip}
                            <LineChip color={chip.color} fontSize={12} height={22} marginRight={6} name={chip.name} textColor={chip.textColor} />
                        {/each}
                        <label class="transit-sub" lineBreak="end" maxLines={1} text={item.detail} verticalAlignment="middle" />
                        <label class="transit-live" fontFamily={$fonts.phf} fontSize={13} marginLeft={4} text="phf-broadcast" verticalAlignment="middle" visibility={item.live ? 'visible' : 'collapse'} />
                    </stacklayout>
                </stacklayout>
                <stacklayout class={item.cancelled ? 'transit-track cancelled' : 'transit-track'} col={2} verticalAlignment="middle">
                    <label class="transit-track-caption" marginTop={6} text={lc('transit_track').toUpperCase()} />
                    <label class="transit-track-value" text={item.track} />
                </stacklayout>
                {#if showBell}
                    <RoundButton
                        accessibilityLabel={item.followed ? lc('train_unfollow') : lc('train_follow')}
                        col={3}
                        iconFontFamily={item.followed ? $fonts.phf : null}
                        icon={item.followed ? 'phf-bell-ringing' : 'ph-bell'}
                        onTap={() => toggleFollow(item.stopTime)}
                        plain={!item.followed}
                        selected={item.followed}
                        size="bar"
                    />
                {/if}
            </gridlayout>
        </Template>
    </collectionview>
    {#if noNetworkAndNoData}
        <canvaslabel row={2}>
            <cgroup textAlignment="center" verticalAlignment="middle">
                <cspan fontFamily={$fonts.mdi} fontSize={50} text="mdi-alert-circle-outline" />
                <cspan fontSize={20} text={'\n' + lc('no_network')} />
            </cgroup>
        </canvaslabel>
    {:else if times && !times.length}
        <label class="transit-empty" row={2} text={lc('no_trains_found')} verticalAlignment="middle" />
    {/if}
    <stacklayout row={3}>
        <FollowingRow onTap={() => onPush({ id: 'followed' })} />
        <TransitousAttribution live={showBell || anyRealTime} note={footer} />
    </stacklayout>
    <activityindicator busy={true} horizontalAlignment="center" row={2} verticalAlignment="middle" visibility={loading && !times ? 'visible' : 'hidden'} />
</gridlayout>
