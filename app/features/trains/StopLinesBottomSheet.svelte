<script lang="ts">
    // The stop page of the transit sheet (bus, tram, metro): the root page of a stop, and the one a stop of a line pushes. What you wait for at a
    // stop is minutes, so the countdown is the big number and the clock sits under it. The lines strip filters; a line with nothing left today
    // stays in the list, under its own title, with its first departure tomorrow. A row opens the line page.
    import { NoNetworkError } from '@akylas/nativescript-app-utils/error';
    import { Template } from '@nativescript-community/svelte-native/components';
    import { showError } from '@shared/utils/showError';
    import dayjs from 'dayjs';
    import { onDestroy, onMount } from 'svelte';
    import Chip from '~/components/ui/Chip.svelte';
    import PageHeader from '~/components/ui/PageHeader.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import LineChip from '~/features/trains/LineChip.svelte';
    import FollowingRow from '~/features/trains/FollowingRow.svelte';
    import TransitousAttribution from '~/features/trains/TransitousAttribution.svelte';
    import { type StopLine, getStopLines, getStopRoutes, getTomorrowStopLines, resolveLine, routesToLines } from '~/features/trains/lines';
    import { latestRequest } from '~/features/trains/latestRequest';
    import { type BoardRow, boardGroups, delayMinutes, delayText, departureCountdown } from '~/features/trains/stopBoard';
    import type { TransitPage } from '~/features/trains/transitSheet';
    import { lc } from '~/helpers/locale';
    import { onNetworkChanged } from '~/services/NetworkService';
    import type { MapPos } from '~/utils/geo';
    import { showSnack } from '~/utils/ui';
    import { colors, fonts, windowInset } from '~/variables';

    export let position: MapPos;
    export let name: string;
    export let onBack: () => void = null;
    export let onPush: (page: TransitPage) => void;

    // a board that is minutes old is wrong: keep it live while the sheet is open
    const REFRESH_INTERVAL = 60 * 1000;

    interface RowItem {
        type: 'row';
        row: BoardRow;
        /** the line is not running now */
        off: boolean;
        /** the number is real time */
        live: boolean;
        text: string;
        unit: string;
        clock: string;
        day: string;
        late: string;
        headsign: string;
        then: string;
    }
    interface LabelItem {
        type: 'label';
        text: string;
    }
    type Item = RowItem | LabelItem;

    let { colorPrimary } = $colors;
    $: ({ colorPrimary } = $colors);

    let loading = false;
    let rows: BoardRow[] = null;
    // every line of the stop, running soon or not
    let lines: StopLine[] = [];
    // the first departures tomorrow, for the lines that have none left
    let tomorrow: StopLine[] = [];
    let now = Date.now();
    let updated = '';
    let lineId: string = null;
    let noNetworkAndNoData = false;
    let refreshTimer: ReturnType<typeof setInterval>;

    const requests = latestRequest();

    // `fresh`: the refresh button asks again, the timer takes what was fetched less than a minute ago
    // `silent`: the timer keeps the board it has when it fails
    async function refresh(fresh = false, silent = false) {
        const isCurrent = requests.start();
        try {
            loading = true;
            const departureLines = await getStopLines(position, { fresh });
            if (!isCurrent()) {
                return;
            }
            rows = departureLines.flatMap((line) => line.directions.map((direction, directionIndex) => ({ line, direction, directionIndex })));
            now = Date.now();
            updated = dayjs(now).format('HH:mm');
            noNetworkAndNoData = false;
            // the lines are a bonus: the departures are shown without them
            const routes = await getStopRoutes(position).catch(() => []);
            if (!isCurrent()) {
                return;
            }
            lines = routesToLines(routes, departureLines, position);
            if (lines.some((line) => !line.directions.length)) {
                const tomorrowLines = await getTomorrowStopLines(position).catch(() => []);
                if (isCurrent()) {
                    tomorrow = tomorrowLines;
                }
            }
        } catch (error) {
            if (!isCurrent() || silent) {
                return;
            }
            if (error instanceof NoNetworkError && !rows) {
                noNetworkAndNoData = true;
            }
            showError(error);
        } finally {
            if (isCurrent()) {
                loading = false;
            }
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

    // a line with no departure to come has no trip yet: look for one tomorrow morning
    async function openLine({ direction, directionIndex, line }: BoardRow) {
        try {
            const resolved = direction ? line : await resolveLine(line, position);
            if (!resolved) {
                showSnack({ message: lc('no_departures_found') });
                return;
            }
            onPush({ id: 'line', line: resolved, directionIndex: direction ? directionIndex : 0, position });
        } catch (error) {
            showError(error);
        }
    }

    function toItem(row: BoardRow, off: boolean): RowItem {
        const first = row.direction?.departures[0];
        const countdown = first ? departureCountdown(first.time, now) : { text: '', unit: '', clock: '', day: '' };
        const laterTimes = row.direction?.departures.slice(1).map((departure) => dayjs(departure.time).format('HH:mm')) ?? [];
        return {
            type: 'row',
            row,
            off,
            live: !!first?.realTime,
            ...countdown,
            late: first ? delayText(delayMinutes(first.time, first.scheduled)) : '',
            headsign: row.direction?.headsign || row.line.longName || '',
            then: laterTimes.length ? lc('departures_then', laterTimes.join(' · ')) : ''
        };
    }
    $: groups = boardGroups({ rows: rows ?? [], lines, tomorrow, now, lineId });
    $: items = rows
        ? [...groups.running.map((row) => toItem(row, false)), ...(groups.later.length ? [{ type: 'label' as const, text: groups.laterTitle }] : []), ...groups.later.map((row) => toItem(row, true))]
        : null;
    $: firstTomorrow = groups.later.find((row) => row.direction)?.direction.departures[0]?.time;
    $: closed = !!rows && !groups.running.length && !!firstTomorrow;
    $: lineCount = lines.length || new Set(rows?.map((row) => row.line.id)).size;
    $: subtitle = closed ? lc('transit_stop_closed_subtitle', lineCount, dayjs(firstTomorrow).format('HH:mm')) : lc('transit_stop_subtitle', lineCount, updated);
    $: anyRealTime = !!rows?.some((row) => row.direction.departures.some((departure) => departure.realTime));
    $: footer = !rows?.length && !groups.later.length ? null : closed ? lc('transit_services_resume') : anyRealTime ? lc('transit_live_legend') : lc('transit_timetable_only');
    function itemTemplateSelector(item: Item) {
        return item.type;
    }
</script>

<gridlayout rows="auto,auto,*,auto">
    <PageHeader {onBack} icon="phf-bus" {subtitle} title={name}>
        <RoundButton accessibilityLabel={lc('refresh')} col={2} icon="ph-arrows-clockwise" size="bar" onTap={() => refresh(true)} />
    </PageHeader>
    <scrollview height={lines.length ? 44 : 0} orientation="horizontal" row={1} scrollBarIndicatorVisible={false}>
        <stacklayout class="transit-strip" orientation="horizontal">
            <Chip label={lc('transit_all')} onTap={() => (lineId = null)} selected={!lineId} />
            {#each lines as line (line.id)}
                <gridlayout class={lineId === line.id ? 'transit-linepill selected' : 'transit-linepill'} on:tap={() => (lineId = lineId === line.id ? null : line.id)}>
                    <LineChip name={line.shortName || line.longName} color={line.color} fontSize={13} height={22} mode={line.mode} textColor={line.textColor} />
                </gridlayout>
            {/each}
        </stacklayout>
    </scrollview>
    <collectionview id="scrollView" {itemTemplateSelector} {items} row={2}>
        <Template key="row" let:item>
            <gridlayout class={item.off ? 'transit-row off' : 'transit-row'} columns="64,*,auto" rippleColor={colorPrimary} on:tap={() => openLine(item.row)}>
                <LineChip color={item.row.line.color} fontSize={14} height={26} mode={item.row.line.mode} name={item.row.line.shortName || item.row.line.longName} textColor={item.row.line.textColor} />
                <stacklayout col={1} verticalAlignment="middle">
                    <label class="transit-headsign" lineBreak="end" maxLines={1} text={item.headsign} />
                    <label class="transit-sub" lineBreak="end" maxLines={1} text={item.then} visibility={item.then ? 'visible' : 'collapse'} />
                </stacklayout>
                <stacklayout col={2} marginLeft={12} verticalAlignment="middle">
                    <stacklayout horizontalAlignment="right" orientation="horizontal">
                        <label class="transit-live" fontFamily={$fonts.phf} text="phf-broadcast" verticalAlignment="middle" visibility={item.live ? 'visible' : 'collapse'} />
                        <label class={item.live ? 'transit-eta' : 'transit-eta off'} text={item.text} verticalAlignment="middle" />
                        <label class={item.live ? 'transit-eta-unit' : 'transit-eta-unit off'} text={item.unit ? ' ' + item.unit : ''} verticalAlignment="bottom" visibility={item.unit ? 'visible' : 'collapse'} />
                    </stacklayout>
                    <stacklayout horizontalAlignment="right" marginTop={3} orientation="horizontal" visibility={item.late || item.clock || item.day ? 'visible' : 'collapse'}>
                        <label class="transit-late" text={item.late} verticalAlignment="middle" visibility={item.late ? 'visible' : 'collapse'} />
                        <label class="transit-sub" text={item.clock || item.day} verticalAlignment="middle" />
                    </stacklayout>
                </stacklayout>
            </gridlayout>
        </Template>
        <Template key="label" let:item>
            <label class="ui-sheet-label" paddingTop={14} text={item.text} />
        </Template>
    </collectionview>
    {#if noNetworkAndNoData}
        <canvaslabel row={2}>
            <cgroup textAlignment="center" verticalAlignment="middle">
                <cspan fontFamily={$fonts.mdi} fontSize={50} text="mdi-alert-circle-outline" />
                <cspan fontSize={20} text={'\n' + lc('no_network')} />
            </cgroup>
        </canvaslabel>
    {:else if items && !items.length}
        <label class="transit-empty" row={2} text={lc('no_departures_found')} verticalAlignment="middle" />
    {/if}
    <stacklayout row={3}>
        <FollowingRow onTap={() => onPush({ id: 'followed' })} />
        <TransitousAttribution live={anyRealTime && !closed} note={footer} />
    </stacklayout>
    <activityindicator busy={true} horizontalAlignment="center" row={2} verticalAlignment="middle" visibility={loading && !rows ? 'visible' : 'hidden'} />
</gridlayout>
