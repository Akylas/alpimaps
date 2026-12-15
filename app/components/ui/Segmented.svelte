<script lang="ts">
    // Two to four short choices under a row (UX rule 18). iOS: a plain track with a selected pill. Android: a
    // connected button group. A value and a callback, no store: the caller decides where the value lives.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    interface Option {
        value: string | number;
        title?: string;
        icon?: string;
    }

    export let options: Option[];
    export let value: string | number;
    export let onChange: (value: string | number) => void = null;
    /** the font of the options' icons */
    export let iconFontFamily: string = null;
    let className: string = null;
    export { className as class };
</script>

<gridlayout class={classes('ui-segments', className)} columns={options.map(() => '*').join(',')} {...$$restProps}>
    <!-- not keyed: in a recycled list template the segments are updated in place -->
    {#each options as option, index}
        <label
            class={classes('ui-segment', index === 0 && 'first', index === options.length - 1 && 'last', option.value === value && 'selected')}
            col={index}
            lineBreak="end"
            maxLines={1}
            on:tap={() => option.value !== value && onChange?.(option.value)}>
            <span fontFamily={iconFontFamily ?? $fonts.ph} text={option.icon ? option.icon + (option.title ? ' ' : '') : ''} />
            <span text={option.title ?? ''} />
        </label>
    {/each}
</gridlayout>
