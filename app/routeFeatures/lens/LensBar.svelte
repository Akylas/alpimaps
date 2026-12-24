<script lang="ts">
    // the row of lenses: one chip each, with its headline value and what state its data is in; looks in `styles/_profile.scss`.
    // Layouts, not buttons: inside the item sheet its pan gesture swallows a native button's touches (see Pill)
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import { type GridLayout, type ScrollView, View } from '@nativescript/core';
    import { createEventDispatcher } from '@shared/utils/svelte/ui';
    import { tick } from 'svelte';
    import { classes } from '~/components/ui/classes';
    import { isEInk } from '~/helpers/theme';
    import type { LensChip, LensId } from '~/routeFeatures/registry';
    import { fonts } from '~/variables';

    export let entries: { id: LensId; icon: string; label: string; chip: LensChip }[];
    export let selected: LensId;

    // the shared dispatcher hands the payload itself to the listener, not a `CustomEvent`
    interface $$Events {
        select: { id: LensId };
        /** a long press: the chip to anchor the menu to */
        menu: { id: LensId; anchor: View };
    }
    const dispatch = createEventDispatcher<$$Events>();

    function onLongPress(id: LensId, event: { object?: unknown }) {
        if (event.object instanceof View) {
            dispatch('menu', { id, anchor: event.object });
        }
    }

    let scroller: NativeViewElementNode<ScrollView>;
    const chips: Record<string, NativeViewElementNode<GridLayout>> = {};

    // the chip of the lens in use is brought to the middle of the row, smoothly once the row is on screen; a row not laid out yet is
    // tried again
    const REVEAL_RETRIES = 5;
    let revealed = false;
    async function revealSelected(retries = REVEAL_RETRIES) {
        await tick();
        const scrollView = scroller?.nativeView;
        const chip = chips[selected]?.nativeView;
        if (!scrollView?.content || !chip) {
            return;
        }
        if (!chip.isLayoutValid) {
            retries > 0 && setTimeout(() => revealSelected(retries - 1), 50);
            return;
        }
        const middle = chip.getLocationRelativeTo(scrollView.content).x + chip.getActualSize().width / 2;
        scrollView.scrollToHorizontalOffset(Math.max(0, middle - scrollView.getActualSize().width / 2), revealed);
        revealed = true;
    }
    // `entries` is a new array on every refresh of the card, and would bring the chip back after the user scrolled the row:
    // a lens that comes or goes moves the chips
    $: ids = entries.map(({ id }) => id).join();
    $: if (selected && scroller && ids) {
        revealSelected();
    }
</script>

<gridlayout height={44} {...$$restProps}>
    <gridlayout class="lens-track">
        <scrollview bind:this={scroller} orientation="horizontal" scrollBarIndicatorVisible={false}>
            <stacklayout orientation="horizontal">
                {#each entries as { chip, id, label }, index (id)}
                    {@const active = id === selected}
                    {@const outdated = chip.state === 'outdated'}
                    {@const missing = chip.state === 'missing'}
                    <gridlayout
                        bind:this={chips[id]}
                        class={classes('lens-chip', active && 'active', missing && 'missing', index === entries.length - 1 && 'last')}
                        columns="auto,auto"
                        verticalAlignment="middle"
                        on:tap={() => dispatch('select', { id })}
                        on:longPress={(event) => onLongPress(id, event)}>
                        <stacklayout orientation="horizontal" verticalAlignment="middle">
                            {#if active && __ANDROID__ && !isEInk}
                                <label class="lens-chip-check" fontFamily={$fonts.ph} text="ph-check" />
                            {/if}
                            <label class="lens-chip-label" maxLines={1} text={label} />
                            {#if !missing && chip.value}
                                <label class="lens-chip-value" maxLines={1} text={chip.value} />
                            {/if}
                            {#if missing}
                                <label class="lens-chip-state" fontFamily={$fonts.ph} text="ph-plus" />
                            {:else if chip.state === 'offline'}
                                <label class="lens-chip-state" fontFamily={$fonts.ph} text="ph-cloud-slash" />
                            {/if}
                            {#if outdated}
                                <absolutelayout class="lens-chip-dot outdated" />
                            {/if}
                            {#if chip.alert}
                                <absolutelayout class="lens-chip-dot" />
                            {/if}
                        </stacklayout>
                        {#if chip.state === 'running'}
                            <activityindicator busy={true} col={1} height={14} marginLeft={6} verticalAlignment="middle" width={14} />
                        {/if}
                    </gridlayout>
                {/each}
            </stacklayout>
        </scrollview>
    </gridlayout>
</gridlayout>
