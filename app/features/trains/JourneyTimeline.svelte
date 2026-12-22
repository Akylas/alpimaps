<script lang="ts">
    // One journey in detail: the times in a column on the left, the line down the middle, one block per leg (its line, headsign, facts, its
    // stops and a way to the map), a dashed walk between, and under a station where a transport ends and another follows, the time to
    // change: a clock, or a warning and the word "tight" when it is short.
    import dayjs from 'dayjs';
    import { formatDistance, formatDuration } from '~/helpers/formatter';
    import { lc } from '~/helpers/locale';
    import { isEInk } from '~/helpers/theme';
    import type { TransitousItinerary, TransitousLeg, TransitousPlace } from '~/features/trains/TransitousService';
    import { type TimelineStop, buildTimelineStops, isWalkLeg, legName } from '~/features/trains/journey';
    import LineChip from '~/features/trains/LineChip.svelte';
    import { colors, fonts } from '~/variables';

    export let itinerary: TransitousItinerary;
    export let from: { name: string };
    export let to: { name: string };
    export let onShowLeg: (leg: TransitousLeg) => void;

    // x of the line, after the times column
    const LINE_X = 84;
    const PLACE_HEIGHT = 56;
    const WALK_HEIGHT = 44;
    const CHANGE_HEIGHT = 32;
    const LEG_LINE_WIDTH = 5;
    const WALK_LINE_WIDTH = 4;
    // `intervals… phase`; a dash that never stops is a plain line, there is no way to unset it
    const DASHED = '5 5 0';
    const SOLID = '1000 0 0';

    let { colorCard, colorOnSurfaceVariant2, colorPrimary } = $colors;
    $: ({ colorCard, colorOnSurfaceVariant2, colorPrimary } = $colors);

    /** the legs whose intermediate stops are listed, by index */
    let expandedLegs: Record<number, boolean> = {};
    function toggleLeg(index: number) {
        expandedLegs = { ...expandedLegs, [index]: !expandedLegs[index] };
    }

    $: stops = buildTimelineStops(itinerary, from, to);

    function formatTime(iso: string) {
        return dayjs(iso).format('HH:mm');
    }
    function legColor(leg: TransitousLeg) {
        if (isEInk) {
            return '#000000';
        }
        return isWalkLeg(leg) ? colorOnSurfaceVariant2 : leg.routeColor ? `#${leg.routeColor}` : colorPrimary;
    }
    function legChipColor(leg: TransitousLeg) {
        return leg.routeColor ? `#${leg.routeColor}` : null;
    }
    function legChipTextColor(leg: TransitousLeg) {
        return leg.routeTextColor ? `#${leg.routeTextColor}` : null;
    }
    function dash(leg?: TransitousLeg) {
        return leg && isWalkLeg(leg) ? DASHED : SOLID;
    }
    function lineWidth(leg?: TransitousLeg) {
        return leg && isWalkLeg(leg) ? WALK_LINE_WIDTH : LEG_LINE_WIDTH;
    }
    function lineColor(leg?: TransitousLeg) {
        return leg ? legColor(leg) : 'transparent';
    }
    // the ends of the journey are filled, the stations between are open
    function dotFill(stop: TimelineStop, index: number) {
        return index === 0 || index === stops.length - 1 ? legColor(stop.after ?? stop.before) : colorCard;
    }
    function departureShown(stop: TimelineStop) {
        return !!stop.departure && (!stop.arrival || formatTime(stop.departure) !== formatTime(stop.arrival));
    }
    function stopTime(place: TransitousPlace) {
        return formatTime(place.departure ?? place.arrival);
    }
    function headsign(leg: TransitousLeg) {
        return leg.headsign || leg.to.name;
    }
    // the train, where it leaves from, how long it takes
    function legFacts(leg: TransitousLeg) {
        const train = leg.displayName || [leg.routeShortName, leg.tripShortName].filter(Boolean).join(' ');
        return [train, leg.from.track ? lc('journey_track', leg.from.track) : null, formatDuration(leg.duration), train ? null : leg.agencyName].filter(Boolean).join(' · ');
    }
    function walkText(leg: TransitousLeg) {
        const duration = formatDuration(leg.duration);
        return leg.distance ? lc('journey_walk_distance', duration, formatDistance(leg.distance)) : lc('journey_walk', duration);
    }
    function changeText(change: TimelineStop['change']) {
        return lc(change.tight ? 'journey_to_change_tight' : 'journey_to_change', formatDuration(change.seconds));
    }
</script>

<stacklayout class="journey-timeline">
    {#each stops as stop, stopIndex}
        <!-- the place: times on the left, the line passes through a dot -->
        <canvasview height={PLACE_HEIGHT}>
            <line dash={dash(stop.before)} startX={LINE_X} startY={0} stopX={LINE_X} stopY={PLACE_HEIGHT / 2} strokeColor={lineColor(stop.before)} strokeWidth={lineWidth(stop.before)} />
            <line dash={dash(stop.after)} startX={LINE_X} startY={PLACE_HEIGHT / 2} stopX={LINE_X} stopY="100%" strokeColor={lineColor(stop.after)} strokeWidth={lineWidth(stop.after)} />
            <circle antiAlias={true} fillColor={dotFill(stop, stopIndex)} left={LINE_X} radius={8.25} strokeColor={legColor(stop.after ?? stop.before)} strokeWidth={3.5} top={PLACE_HEIGHT / 2} />
            <stacklayout horizontalAlignment="left" verticalAlignment="middle" width={LINE_X - 20}>
                <label class="journey-time" horizontalAlignment="right" text={stop.arrival ? formatTime(stop.arrival) : null} visibility={stop.arrival ? 'visible' : 'collapse'} />
                <label class={stop.arrival ? 'journey-time-leave' : 'journey-time'} horizontalAlignment="right" text={departureShown(stop) ? formatTime(stop.departure) : null} visibility={departureShown(stop) ? 'visible' : 'collapse'} />
            </stacklayout>
            <label class="journey-place-name" lineBreak="end" marginLeft={LINE_X + 22} marginRight={16} maxLines={2} text={stop.name} verticalAlignment="middle" />
        </canvasview>
        {#if stop.change}
            <!-- the time to change, under the station where the first transport ends -->
            <canvasview height={CHANGE_HEIGHT}>
                <line dash={dash(stop.after)} startX={LINE_X} startY={0} stopX={LINE_X} stopY="100%" strokeColor={lineColor(stop.after)} strokeWidth={lineWidth(stop.after)} />
                <label class={stop.change.tight ? 'journey-pill tight' : 'journey-pill'} horizontalAlignment="left" marginLeft={LINE_X + 22} verticalAlignment="top">
                    <span fontFamily={stop.change.tight ? $fonts.phf : $fonts.ph} text={stop.change.tight ? 'phf-warning ' : 'ph-clock '} />
                    <span text={changeText(stop.change)} />
                </label>
            </canvasview>
        {/if}
        {#if stop.after && isWalkLeg(stop.after)}
            <canvasview height={WALK_HEIGHT}>
                <line dash={DASHED} startX={LINE_X} startY={0} stopX={LINE_X} stopY="100%" strokeColor={legColor(stop.after)} strokeWidth={WALK_LINE_WIDTH} />
                <stacklayout class="journey-walk" marginLeft={LINE_X + 22} orientation="horizontal" verticalAlignment="middle">
                    <label class="journey-walk-glyph" fontFamily={$fonts.ph} text="ph-person-simple-walk" verticalAlignment="middle" />
                    <label class="journey-walk-text" lineBreak="end" maxLines={1} text={walkText(stop.after)} verticalAlignment="middle" />
                </stacklayout>
            </canvasview>
        {:else if stop.after}
            <!-- the leg: the line goes on in its colour -->
            <canvasview>
                <line dash={SOLID} startX={LINE_X} startY={0} stopX={LINE_X} stopY="100%" strokeColor={legColor(stop.after)} strokeWidth={LEG_LINE_WIDTH} />
                <stacklayout class="journey-leg" marginLeft={LINE_X + 22}>
                    <gridlayout columns="auto,*">
                        <LineChip
                            color={legChipColor(stop.after)}
                            fontSize={14}
                            height={26}
                            mode={stop.after.mode}
                            name={legName(stop.after)}
                            textColor={legChipTextColor(stop.after)} />
                        <label class="journey-leg-title" col={1} lineBreak="end" maxLines={1} text={headsign(stop.after)} verticalAlignment="middle" />
                    </gridlayout>
                    <label class="journey-leg-facts" lineBreak="end" maxLines={2} text={legFacts(stop.after)} />
                    {#if stop.after.intermediateStops?.length}
                        <stacklayout class="journey-link" orientation="horizontal" on:tap={() => toggleLeg(stop.afterIndex)}>
                            <label class="journey-link-glyph" fontFamily={$fonts.ph} text={expandedLegs[stop.afterIndex] ? 'ph-caret-up' : 'ph-caret-down'} verticalAlignment="middle" />
                            <label
                                class="journey-link-text"
                                text={expandedLegs[stop.afterIndex] ? lc('journey_hide_stops', stop.after.intermediateStops.length) : lc('stops_count', stop.after.intermediateStops.length)}
                                verticalAlignment="middle" />
                        </stacklayout>
                        {#if expandedLegs[stop.afterIndex]}
                            {#each stop.after.intermediateStops as intermediate}
                                <gridlayout class="journey-stop" columns="52,*">
                                    <label class="journey-stop-time" text={stopTime(intermediate)} />
                                    <label class="journey-stop-name" col={1} lineBreak="end" maxLines={1} text={intermediate.name} />
                                </gridlayout>
                            {/each}
                        {/if}
                    {/if}
                    <stacklayout class="journey-link" orientation="horizontal" on:tap={() => onShowLeg(stop.after)}>
                        <label class="journey-link-glyph" fontFamily={$fonts.ph} text="ph-path" verticalAlignment="middle" />
                        <label class="journey-link-text" text={lc('show_on_map')} verticalAlignment="middle" />
                    </stacklayout>
                </stacklayout>
            </canvasview>
        {/if}
    {/each}
</stacklayout>
