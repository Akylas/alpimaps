<script lang="ts">
    // The native slider works in whole steps, so a fractional `step` is carried by scaling the
    // whole range by a factor.
    import { prompt } from '@nativescript-community/ui-dialogs';
    import { showError } from '@shared/utils/showError';
    import type { Readable, Writable } from 'svelte/store';
    import { classes } from '~/components/ui/classes';
    import { fonts } from '~/variables';

    export let title: string;
    export let description: string = null;
    export let store: Writable<number> & { reset?: () => void };
    export let min: number;
    export let max: number;
    export let step = 1;
    export let format: (value: number) => string = null;
    /** the leading icon of the title line: a Phosphor glyph */
    export let icon: string = null;
    /** an info glyph follows the title, which then calls this */
    export let onInfo: () => void = null;
    /** a settings button after the value chip */
    export let onSettings: () => void = null;
    /** Whether the value is not the default: a glyph goes back to it, while the long press always does. */
    export let overridden: Readable<boolean> = null;
    let className: string = null;
    export { className as class };

    $: factor = step >= 1 ? 1 : Math.round(1 / step);
    $: decimals = factor === 1 ? 0 : String(factor).length - 1;

    // Material's BaseSlider throws on an off-grid value (stale stored value, or a recycled row whose
    // min/max/step lag behind), so snap+clamp here. The store is left alone on purpose.
    $: scaledStep = Math.max(step * factor, 1);
    $: scaledMin = min * factor;
    $: scaledMax = max * factor;
    $: sliderValue = Math.min(scaledMax, Math.max(scaledMin, scaledMin + Math.round(($store * factor - scaledMin) / scaledStep) * scaledStep));

    // a recycled row can get another `format`: the label follows it
    $: displayed = format ? format($store) : $store.toFixed(decimals);

    function onValueChange(event) {
        const value = event.value / factor;
        if (value !== $store) {
            store.set(value);
        }
    }

    // a store without `reset` has no default to go back to
    function resetValue() {
        store.reset?.();
    }

    async function promptForValue() {
        try {
            const result = await prompt({
                title,
                defaultText: String($store),
                capitalizationType: 'none',
                textFieldProperties: { keyboardType: 'number' }
            });
            if (result?.result && result.text?.length) {
                const value = parseFloat(result.text);
                if (!isNaN(value)) {
                    store.set(Math.max(min, Math.min(max, value)));
                }
            }
        } catch (error) {
            showError(error);
        }
    }
</script>

<!-- nothing gets a column of its own below the title line: the slider spans the full width, under the icon too (COMPONENTS.md, Slider row) -->
<gridlayout class={classes('ui-srow', className)} columns="auto,*,auto,auto,auto" rows="auto,auto,auto" {...$$restProps}>
    <label class="ui-row-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
    <!-- the info glyph is right after the last word of the title and is about it: the title opens the explanation -->
    <label class="ui-srow-title" col={1} on:longPress={resetValue} on:tap={() => onInfo?.()}>
        <span text={title} />
        <span class="ui-srow-info" fontFamily={$fonts.ph} text={onInfo ? ' ph-info' : ''} />
    </label>
    <!-- always there: a row in a list template keeps its structure from one item to the next -->
    <label class="ui-srow-reset" col={2} fontFamily={$fonts.ph} text="ph-arrow-counter-clockwise" visibility={$overridden ? 'visible' : 'collapse'} on:tap={resetValue} />
    <label class="ui-chip ui-srow-value" col={3} text={displayed} on:longPress={resetValue} on:tap={promptForValue} />
    <!-- acts on the value, so it is after the chip -->
    <label class="ui-srow-settings" col={4} fontFamily={$fonts.ph} text="ph-sliders-horizontal" visibility={onSettings ? 'visible' : 'collapse'} on:tap={() => onSettings?.()} />
    {#if description}
        <label class="ui-srow-description" col={1} colSpan={4} row={1} text={description} textWrap={true} on:longPress={resetValue} />
    {/if}
    <slider colSpan={5} maxValue={scaledMax} minValue={scaledMin} row={2} stepSize={scaledStep} value={sliderValue} on:valueChange={onValueChange} />
</gridlayout>
