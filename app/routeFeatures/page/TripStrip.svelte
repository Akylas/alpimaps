<script lang="ts">
    // the ride under the tiles of the route page: when it leaves and arrives, and right of the times, one over the other, the small figures the
    // features have for it (the sun and the moon, as oss-weather says them), a tap on one saying what it is. A line under them for what is worth a few words
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { formatTime, lc } from '~/helpers/locale';
    import { lensInGreys } from '~/stores/mapStore';
    import type { IItem } from '~/models/Item';
    import { routeAnalysisChanges } from '~/routeFeatures/analysisRunner';
    import { dayFormat, tripTimes } from '~/routeFeatures/page/trip';
    import { liveRouteFeatures, routeTrip } from '~/routeFeatures/registry';
    import { showSnack } from '~/utils/ui';
    import { utcOffsetAt } from '~/utils/timezone';
    import { colors, fonts } from '~/variables';

    export let item: IItem;
    /** the When panel is under the strip: the caret says it */
    export let open = false;

    const greys = lensInGreys();

    // no payload: the listener gets `undefined`
    interface $$Events {
        when: undefined;
    }
    const dispatch = createEventDispatcher<$$Events>();
    /** one over the other beside the times: three are as high as the times are */
    const MAX_CHIPS = 3;

    let { colorError, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors;
    $: ({ colorError, colorOnSurface, colorOnSurfaceVariant, colorPrimary } = $colors);

    // `>= 0` is always true: it reruns these when the analysis changed in place
    $: times = $routeAnalysisChanges >= 0 ? tripTimes(item, Date.now(), utcOffsetAt) : null;
    $: figures = $routeAnalysisChanges >= 0 ? routeTrip($liveRouteFeatures, { item }) : { chips: [], note: '' };

    // a ride for another day says which; one that goes on past midnight says how many days
    const clock = (at: number) => formatTime(at, 'LT', times.offsetAt(at));
    $: leaveDay = times && dayFormat(times.startDay);
    $: leave = !times ? '' : times.now ? lc('now') : `${leaveDay ? formatTime(times.start, leaveDay, times.offsetAt(times.start)) + ' ' : ''}${clock(times.start)}`;
    $: arrive = !times ? '' : `${clock(times.end)}${times.endShift > 0 ? ' +' + times.endShift : ''}`;
</script>

{#if times}
    <gridlayout class="route-trip" columns="auto,auto,auto,*,auto" rippleColor={colorPrimary} rows="auto,auto" on:tap={() => dispatch('when')} {...$$restProps}>
        <!-- the start of a snapshot that has aged is in the colour of the banner that offers to move it -->
        <label verticalAlignment="middle">
            <cspan color={times.outdated ? colorError : colorOnSurface} fontSize={18} fontWeight="bold" text={leave} />
            <cspan color={colorOnSurfaceVariant} fontSize={11} text={'\n' + lc('trip_leave')} />
        </label>
        <label class="route-trip-arrow" col={1} fontFamily={$fonts.ph} text="ph-arrow-right" />
        <label col={2} verticalAlignment="middle">
            <cspan color={colorOnSurface} fontSize={18} fontWeight="bold" text={arrive} />
            <cspan color={colorOnSurfaceVariant} fontSize={11} text={'\n' + lc('trip_arrive')} />
        </label>
        <!-- right of the times, one over the other: a week day or a date does not squeeze them. A tap says what a chip is -->
        <stacklayout col={3} horizontalAlignment="right" verticalAlignment="middle">
            {#each figures.chips.slice(0, MAX_CHIPS) as chip (chip.key)}
                <stacklayout horizontalAlignment="right" marginLeft={10} orientation="horizontal" on:tap={() => chip.help && showSnack({ message: chip.help })}>
                    <label color={greys ? colorOnSurface : (chip.color ?? colorOnSurfaceVariant)} fontFamily={$fonts.mdi} fontSize={16} text={chip.icon} verticalAlignment="middle" />
                    <label class="route-trip-chip-text" text={chip.text} />
                </stacklayout>
            {/each}
        </stacklayout>
        <label class="route-caret" col={4} fontFamily={$fonts.ph} text={open ? 'ph-caret-up' : 'ph-caret-down'} />
        {#if figures.note}
            <label class="route-trip-note" colSpan={5} row={1} text={figures.note} textWrap={true} />
        {/if}
    </gridlayout>
{/if}
