<script lang="ts">
    // A popover with one slider (COMPONENTS.md, "Slider row"): the title, the value in a chip that is as wide as its text, the slider with
    // its two ends, and an arrow back to the default when there is one. Like a settings row, in a popover. The panel is the system's on
    // iOS (see `_action-menu.scss`). The native slider works in whole steps: a fractional `step` scales the whole range.
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { View } from '@nativescript/core';
    import { tick } from 'svelte';
    import { fonts } from '~/variables';
    import { relayoutPopover } from './relayoutPopover';

    export let title: string = null;
    export let icon: string = null;
    export let min = 0;
    export let max = 1;
    export let step: number = null;
    export let value: number;
    export let defaultValue: number = null;
    export let formatter: (value: number) => string = null;
    export let valueFormatter: (value: number) => string = null;
    export let onChange: (value: number) => void = null;
    export let width = 316;

    $: actualStep = step > 0 ? step : (max - min) / 100;
    $: factor = actualStep >= 1 ? 1 : Math.round(1 / actualStep);
    $: decimals = factor === 1 ? 0 : String(factor).length - 1;
    $: scaledStep = Math.max(actualStep * factor, 1);
    $: scaledMin = min * factor;
    $: scaledMax = max * factor;
    // an off-grid value would throw in Material's slider: snapped and clamped
    $: sliderValue = Math.min(scaledMax, Math.max(scaledMin, scaledMin + Math.round((value * factor - scaledMin) / scaledStep) * scaledStep));
    $: shown = (valueFormatter ?? ((current: number) => current.toFixed(decimals)))(value);
    $: hasDefault = defaultValue !== null && defaultValue !== undefined;
    $: atDefault = hasDefault && Math.abs(value - defaultValue) < actualStep / 2;

    let root: NativeViewElementNode<View>;
    // the popover does not lay its content out again when the chip needs more room (that was the value cut to `…`): asked for
    async function relayout() {
        await tick();
        relayoutPopover(root?.nativeView);
    }
    function onValueChange(event: { value: number }) {
        const next = event.value / factor;
        if (next !== value) {
            value = next;
            onChange?.(next);
            relayout();
        }
    }
    function reset() {
        value = defaultValue;
        onChange?.(defaultValue);
        relayout();
    }
</script>

<gesturerootview bind:this={root} columns="auto" ios:iosIgnoreSafeArea={true} rows="auto">
    <gridlayout class="ui-menu ui-slidermenu" columns="auto,*,auto" rows="auto,auto" {width}>
        <label class="ui-srow-title" fontFamily={$fonts.ph} marginRight={8} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
        <label class="ui-srow-title" col={1} text={title ?? ''} />
        <!-- as wide as its text: a chip next to a title that wraps takes what it needs first -->
        <label class="ui-chip ui-srow-value" col={2} horizontalAlignment="right" text={shown} />
        <gridlayout class="ui-slidermenu-track" colSpan={3} columns="*,auto" row={1} rows="auto,auto">
            <slider maxValue={scaledMax} minValue={scaledMin} stepSize={scaledStep} value={sliderValue} on:valueChange={onValueChange} />
            <label class="ui-srow-reset" col={1} fontFamily={$fonts.ph} text="ph-arrow-counter-clockwise" verticalAlignment="middle" visibility={hasDefault && !atDefault ? 'visible' : 'collapse'} on:tap={reset} />
            <!-- the words (or numbers) under the two ends, as in a settings row -->
            <gridlayout class="ui-prow-captions" columns="*,*" row={1}>
                <label class="ui-prow-caption" text={(formatter ?? ((current) => String(current)))(min)} />
                <label class="ui-prow-caption" col={1} horizontalAlignment="right" text={(formatter ?? ((current) => String(current)))(max)} />
            </gridlayout>
        </gridlayout>
    </gridlayout>
</gesturerootview>
