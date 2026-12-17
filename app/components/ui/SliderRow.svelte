<script lang="ts">
    // A setting as a row of a popover or a sheet (COMPONENTS.md, "Profile settings popover"): a short title with an info glyph, the value in a chip with
    // its unit, the slider, a word under each end and a tick where the setting starts. A changed row has a dot and its own arrow back to the start.
    // With `slider` null it is a switch (a title, one line and the system's switch). The slider works in whole steps: the caller scales.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    export let title: string;
    export let subtitle: string = null;
    /** the info glyph follows the title and calls this */
    export let onInfo: () => void = null;
    /** the chip of the value, with its unit */
    export let valueText = '';
    export let changed = false;
    export let onReset: () => void = null;
    export let slider: { min: number; max: number; step: number; value: number } = null;
    /** the switch */
    export let checked = false;
    /** 0 to 1: where the tick of the starting value is on the track */
    export let defaultPosition = 0;
    export let captionLeft = '';
    export let captionRight = '';
    export let onSlide: (value: number) => void = null;
    export let onSwitch: (checked: boolean) => void = null;
    let className: string = null;
    export { className as class };

    // the tick sits between two columns of the track (a star is a whole number)
    $: tickColumns = `${Math.round(Math.min(Math.max(defaultPosition, 0.001), 0.999) * 1000)}*,${Math.round((1 - Math.min(Math.max(defaultPosition, 0.001), 0.999)) * 1000)}*`;

    function handleSlide(event: { value: number }) {
        if (slider && event.value !== slider.value) {
            onSlide?.(event.value);
        }
    }
</script>

<gridlayout class={classes('ui-prow', slider ? 'slider' : 'switch', className)} columns="*,auto,auto" rows="auto,auto,auto,auto" {...$$restProps}>
    <!-- a dot says the row is not at its start -->
    <label class="ui-prow-dot" fontFamily={$fonts.phf} rowSpan={2} text="phf-circle" verticalAlignment="top" visibility={changed ? 'visible' : 'collapse'} />
    <stacklayout col={0} verticalAlignment="middle">
        <label class="ui-prow-title" lineBreak="end" maxLines={1} on:tap={() => onInfo?.()}>
            <span text={title} />
            <span class="ui-prow-info" fontFamily={$fonts.ph} text={onInfo ? ' ph-info' : ''} />
        </label>
        <label class="ui-prow-subtitle" text={subtitle ?? ''} textWrap={true} visibility={subtitle ? 'visible' : 'collapse'} />
    </stacklayout>
    <label class="ui-prow-reset" col={1} fontFamily={$fonts.ph} text="ph-arrow-counter-clockwise" verticalAlignment="middle" visibility={changed && onReset ? 'visible' : 'collapse'} on:tap={() => onReset?.()} />
    <label class="ui-chip ui-prow-value" col={2} text={valueText} verticalAlignment="middle" visibility={slider ? 'visible' : 'collapse'} />
    <switch checked={checked} col={2} verticalAlignment="middle" visibility={slider ? 'collapse' : 'visible'} on:checkedChange={(event) => onSwitch?.(event.value)} />
    {#if slider}
        <slider class="ui-prow-slider" colSpan={3} maxValue={slider.max} minValue={slider.min} row={1} stepSize={slider.step} value={slider.value} on:valueChange={handleSlide} />
        <gridlayout class="ui-prow-ticks" colSpan={3} columns={tickColumns} row={2}>
            <absolutelayout class="ui-prow-tick" col={1} horizontalAlignment="left" />
        </gridlayout>
        <gridlayout class="ui-prow-captions" colSpan={3} columns="*,*" row={3}>
            <label class="ui-prow-caption" text={captionLeft} />
            <label class="ui-prow-caption" col={1} horizontalAlignment="right" text={captionRight} />
        </gridlayout>
    {/if}
</gridlayout>
