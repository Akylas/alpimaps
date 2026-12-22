<script lang="ts">
    // A popover with one slider (COMPONENTS.md, "Slider row"): a setting row (`SettingRow`) with the title, the value in a chip that is as wide
    // as its text, the slider with its two ends, and an arrow back to the default when there is one. The panel is the system's on iOS (see
    // `_action-menu.scss`).
    import type { NativeViewElementNode } from '@nativescript-community/svelte-native/dom';
    import type { View } from '@nativescript/core';
    import { tick } from 'svelte';
    import SettingRow from './SettingRow.svelte';
    import { relayoutPopover } from './relayoutPopover';
    import { sliderScale, toSliderValue } from './sliderScale';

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

    $: scale = sliderScale({ min, max, step });
    $: shown = (valueFormatter ?? ((current: number) => current.toFixed(scale.decimals)))(value);
    $: hasDefault = defaultValue !== null && defaultValue !== undefined;
    $: atDefault = hasDefault && toSliderValue(scale, value) === toSliderValue(scale, defaultValue);

    let root: NativeViewElementNode<View>;
    // the popover does not lay its content out again when the chip needs more room (that was the value cut to `…`): asked for
    async function relayout() {
        await tick();
        relayoutPopover(root?.nativeView);
    }
    function change(next: number) {
        value = next;
        onChange?.(next);
        relayout();
    }
</script>

<gesturerootview bind:this={root} columns="auto" ios:iosIgnoreSafeArea={true} rows="auto">
    <stacklayout class="ui-menu" {width}>
        <SettingRow
            captionLeft={(formatter ?? String)(min)}
            captionRight={(formatter ?? String)(max)}
            changed={hasDefault && !atDefault}
            compact
            {icon}
            onReset={() => change(defaultValue)}
            onSlide={change}
            slider={{ min, max, step, value }}
            title={title ?? ''}
            valueText={shown}
        />
    </stacklayout>
</gesturerootview>
