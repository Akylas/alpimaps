<script lang="ts">
    // A setting as a row of a sheet or a popover (COMPONENTS.md, "Slider row"): an icon, the title with an info glyph after it, what it says
    // under it, a value chip and the slider, or the system's switch. Nothing gets a column of its own below the title line, so the slider spans
    // the full width. A changed row has an arrow back to its start; a long press on the title or the chip does the same. `compact`: the
    // density of a popover, with a dot on a changed row. The slider takes the range of the setting, not whole steps (`sliderScale`).
    import { AccessibilityRole } from '@nativescript/core';
    import { lc } from '~/helpers/locale';
    import { fonts } from '~/variables';
    import { classes } from './classes';
    import { fromSliderValue, sliderScale, toSliderValue } from './sliderScale';

    export let title: string;
    export let description: string = null;
    /** a line before the description: where the setting stands */
    export let caption: string = null;
    /** the leading icon: a Phosphor glyph */
    export let icon: string = null;
    /** the info glyph follows the title, and the title calls this */
    export let onInfo: () => void = null;
    /** a settings button after the value chip */
    export let onSettings: () => void = null;
    export let changed = false;
    export let onReset: () => void = null;
    export let compact = false;
    /** the chip of the value, with its unit */
    export let valueText = '';
    export let onValueTap: () => void = null;
    /** no slider: the row has a switch */
    export let slider: { min: number; max: number; step?: number; value: number } = null;
    /** 0 to 1: where the tick of the starting value is on the track */
    export let defaultPosition: number = null;
    export let captionLeft = '';
    export let captionRight = '';
    export let onSlide: (value: number) => void = null;
    export let checked = false;
    export let onSwitch: (checked: boolean) => void = null;
    /** a tap anywhere on the row turns the switch, which only shows the state (the native one would toggle twice) */
    export let rowTap = false;
    let className: string = null;
    export { className as class };

    $: scale = slider ? sliderScale(slider) : null;
    // the tick sits between two columns of the track (a star is a whole number)
    $: tickPosition = Math.round(Math.min(Math.max(defaultPosition ?? 0, 0.001), 0.999) * 1000);
    $: tickColumns = `${tickPosition}*,${1000 - tickPosition}*`;

    function handleSlide(event: { value: number }) {
        const value = fromSliderValue(scale, event.value);
        if (value !== slider.value) {
            onSlide?.(value);
        }
    }

    function handleRowTap() {
        if (rowTap) {
            onSwitch?.(!checked);
        }
    }

    // the title is the info button when there is one, else part of the row
    function handleTitleTap() {
        if (onInfo) {
            onInfo();
        } else {
            handleRowTap();
        }
    }

    // a slider row only resets from its texts: a long press on the slider itself is the user's hand on it
    function handleRowLongPress() {
        if (!slider) {
            onReset?.();
        }
    }
</script>

<gridlayout
    class={classes('ui-srow', compact && 'compact', compact && (slider ? 'slider' : 'switch'), className)}
    columns="auto,*,auto,auto,auto"
    rows="auto,auto,auto,auto,auto"
    {...$$restProps}
    on:longPress={handleRowLongPress}
    on:tap={handleRowTap}
>
    <label class="ui-row-icon" fontFamily={$fonts.ph} text={icon ?? ''} visibility={icon ? 'visible' : 'collapse'} />
    <label class="ui-srow-dot" col={1} fontFamily={$fonts.phf} rowSpan={2} text="phf-circle" visibility={compact && changed ? 'visible' : 'collapse'} />
    <label class="ui-srow-title" col={1} on:longPress={() => onReset?.()} on:tap={handleTitleTap}>
        <span text={title} />
        <span class="ui-srow-info" fontFamily={$fonts.ph} text={onInfo ? ' ph-info' : ''} />
    </label>
    <!-- always there: a row in a list template keeps its structure from one item to the next -->
    <label
        class="ui-srow-reset"
        accessibilityLabel={lc('reset')}
        accessibilityRole={AccessibilityRole.Button}
        col={2}
        fontFamily={$fonts.ph}
        text="ph-arrow-counter-clockwise"
        visibility={changed && onReset ? 'visible' : 'collapse'}
        on:tap={() => onReset?.()}
    />
    <stacklayout col={1} colSpan={slider ? 4 : 3} row={1} visibility={caption || description ? 'visible' : 'collapse'} on:longPress={() => onReset?.()}>
        <label class="ui-srow-description" text={caption ?? ''} textWrap={true} visibility={caption ? 'visible' : 'collapse'} />
        <label class="ui-srow-description" text={description ?? ''} textWrap={true} visibility={description ? 'visible' : 'collapse'} />
    </stacklayout>
    {#if slider}
        <label class="ui-chip ui-srow-value" col={3} text={valueText} on:longPress={() => onReset?.()} on:tap={() => onValueTap?.()} />
        <label
            class="ui-srow-settings"
            accessibilityLabel={lc('settings')}
            accessibilityRole={AccessibilityRole.Button}
            col={4}
            fontFamily={$fonts.ph}
            text="ph-sliders-horizontal"
            visibility={onSettings ? 'visible' : 'collapse'}
            on:tap={() => onSettings?.()}
        />
        <slider
            accessibilityLabel={title}
            colSpan={5}
            maxValue={scale.max}
            minValue={scale.min}
            row={2}
            stepSize={scale.step}
            value={toSliderValue(scale, slider.value)}
            on:valueChange={handleSlide}
        />
        {#if defaultPosition !== null}
            <gridlayout class="ui-srow-ticks" colSpan={5} columns={tickColumns} row={3}>
                <absolutelayout class="ui-srow-tick" col={1} horizontalAlignment="left" />
            </gridlayout>
        {/if}
        {#if captionLeft || captionRight}
            <gridlayout class="ui-srow-captions" colSpan={5} columns="*,*" row={4}>
                <label class="ui-srow-caption" text={captionLeft} />
                <label class="ui-srow-caption" col={1} horizontalAlignment="right" text={captionRight} />
            </gridlayout>
        {/if}
    {:else}
        <switch
            accessibilityLabel={title}
            {checked}
            col={4}
            isUserInteractionEnabled={!rowTap}
            marginLeft={10}
            rowSpan={2}
            verticalAlignment="top"
            on:checkedChange={(event) => onSwitch?.(event.value)}
        />
    {/if}
</gridlayout>
