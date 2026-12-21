<script lang="ts">
    // the day and the time of the sky, in the settings sheet
    import { onDestroy } from 'svelte';
    import type { Readable } from 'svelte/store';
    import { formatDate, formatTime, lc } from '~/helpers/locale';
    import { peakFinderSunTimes } from '~/mapModules/features/peakFinderSun';
    import { skyTime } from '~/stores/terrainStore';
    import Button from '~/components/ui/Button.svelte';
    import RoundButton from '~/components/ui/RoundButton.svelte';
    import { colors } from '~/variables';

    export let title: string = null;
    /** The day's rise and set to show: the panorama's by default. */
    export let times: Readable<{ rise: number; set: number }> = peakFinderSunTimes;

    const MINUTE = 60000;
    const DAY = 24 * 60 * MINUTE;

    $: ({ colorOnSurfaceVariant, colorPrimary } = $colors);

    let now = Date.now();
    const clock = setInterval(() => (now = Date.now()), 30000);
    onDestroy(() => clearInterval(clock));

    $: moment = $skyTime ?? now;
    $: dayStart = new Date(moment).setHours(0, 0, 0, 0);
    // 5 minute grid rounded here: a slider step would draw 288 ticks
    $: minutes = Math.round((moment - dayStart) / MINUTE / 5) * 5;
    $: riseSet = [$times.rise && `↑ ${formatTime($times.rise)}`, $times.set && `↓ ${formatTime($times.set)}`].filter(Boolean).join('  ·  ');

    function setMinutes(event) {
        const value = dayStart + Math.round(event.value / 5) * 5 * MINUTE;
        if (Math.abs(value - moment) >= MINUTE) {
            skyTime.set(value);
        }
    }

    function shiftDays(days: number) {
        skyTime.set(moment + days * DAY);
    }
</script>

<gridlayout class="pk-time" columns="auto,*,auto,auto" padding={title ? '6 16 0 16' : 0} rows="auto,auto,auto" {...$$restProps}>
    <label class="pk-time-title" colSpan={4} text={title} visibility={title ? 'visible' : 'collapse'} />
    <RoundButton accessibilityLabel={lc('previous')} allowRepeatTaps={true} icon="ph-caret-left" onTap={() => shiftDays(-1)} plain={true} row={1} size="bar" />
    <label class="pk-time-date" col={1} row={1} text={formatDate(moment, 'll')} />
    <RoundButton accessibilityLabel={lc('next')} allowRepeatTaps={true} col={2} icon="ph-caret-right" onTap={() => shiftDays(1)} plain={true} row={1} size="bar" />
    <Button class="pk-time-now" col={3} color={$skyTime === null ? colorOnSurfaceVariant : colorPrimary} kind="text" label={lc('now')} onTap={() => skyTime.set(null)} row={1} size="small" />
    <slider accessibilityLabel={lc('time')} colSpan={3} color={colorPrimary} maxValue={1435} minValue={0} row={2} value={minutes} on:valueChange={setMinutes} />
    <stacklayout col={3} row={2} verticalAlignment="center">
        <label class="pk-time-clock" text={formatTime(moment)} />
        {#if riseSet}
            <label class="pk-time-riseset" text={riseSet} />
        {/if}
    </stacklayout>
</gridlayout>
