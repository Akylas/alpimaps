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
    const CHIP_HEIGHT = 18;

    let { colorOnSurfaceVariant } = $colors;
    $: ({ colorOnSurfaceVariant } = $colors);

    let lines: StopLine[] = [];
    let view: NativeViewElementNode<StackLayout>;

    // the chips fade in once they are there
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
        lines = [];
        if (view?.nativeView) {
            view.nativeView.opacity = 1;
        }
        try {
            const result = await getLinesAtStop(id, excluded, position);
            if (id === stopId && excluded === excludedId) {
                lines = result;
                fadeIn();
            }
        } catch (error) {
            DEV_LOG && console.error('StopLineChips', error);
        }
    }
    $: load(stopId, excludedId);
</script>

<!-- iOS: a list cell keeps the size it had before the chips came, so the room of a row of chips is kept from the start -->
<stacklayout bind:this={view} minHeight={__IOS__ ? CHIP_HEIGHT : 0} orientation="horizontal" visibility={lines.length || __IOS__ ? 'visible' : 'collapse'}>
    {#each lines.filter((line) => line.shortName || line.longName).slice(0, MAX_CHIPS) as line (line.id)}
        <LineChip name={line.shortName || line.longName} color={line.color} fontSize={11} height={CHIP_HEIGHT} marginRight={4} textColor={line.textColor} />
    {/each}
    <label color={colorOnSurfaceVariant} fontSize={12} text={`+${lines.length - MAX_CHIPS}`} verticalAlignment="middle" visibility={lines.length > MAX_CHIPS ? 'visible' : 'collapse'} />
</stacklayout>
