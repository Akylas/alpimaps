<script context="module" lang="ts">
    // a list recycles its cells: what a stop answered once is kept for the next time it is shown
    const answers = new Map<string, StopLine[]>();
</script>

<script lang="ts">
    // the other lines of a stop, as chips under its name
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { StackLayout } from '@nativescript/core';
    import { tick } from 'svelte';
    import { type StopLine, getLinesAtStop } from '~/features/trains/lines';
    import LineChip from '~/features/trains/LineChip.svelte';
    import { colors } from '~/variables';
    import type { MapPos } from '~/utils/geo';

    export let stopId: string;
    /** the line the stop is read in: not one of its own other lines */
    export let excludedId: string;
    export let position: MapPos;

    const MAX_CHIPS = 6;

    let { colorOnSurfaceVariant } = $colors;
    $: ({ colorOnSurfaceVariant } = $colors);

    let lines: StopLine[] = [];
    let view: NativeViewElementNode<StackLayout>;

    // chips that come from the network fade in, the ones already known are there at once
    async function fadeIn() {
        await tick();
        const nativeView = view?.nativeView;
        if (nativeView) {
            nativeView.opacity = 0;
            nativeView.animate({ opacity: 1, duration: 200 }).catch(() => {});
        }
    }

    // the lines are a bonus of the stop: failing to get them leaves the stop as it is
    async function load(id: string, excluded: string) {
        const key = `${id}:${excluded}`;
        lines = answers.get(key) ?? [];
        if (view?.nativeView) {
            view.nativeView.opacity = 1;
        }
        if (!lines.length && !answers.has(key)) {
            try {
                const result = await getLinesAtStop(id, excluded, position);
                answers.set(key, result);
                if (key === `${stopId}:${excludedId}`) {
                    lines = result;
                    fadeIn();
                }
            } catch (error) {
                DEV_LOG && console.error('StopLineChips', error);
            }
        }
    }
    $: load(stopId, excludedId);
</script>

<stacklayout bind:this={view} orientation="horizontal" visibility={lines.length ? 'visible' : 'collapse'}>
    {#each lines.slice(0, MAX_CHIPS) as line (line.id)}
        <LineChip name={line.shortName || line.longName} color={line.color} fontSize={11} height={18} marginRight={4} textColor={line.textColor} />
    {/each}
    <label color={colorOnSurfaceVariant} fontSize={12} text={`+${lines.length - MAX_CHIPS}`} verticalAlignment="middle" visibility={lines.length > MAX_CHIPS ? 'visible' : 'collapse'} />
</stacklayout>
