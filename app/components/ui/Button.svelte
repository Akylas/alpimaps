<script lang="ts">
    // The button of the design. A label and not an `mdbutton`: inside a sheet the sheet's pan gesture swallows
    // a native button's touches. Looks, per platform, are all in `.ui-btn`.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    export let kind: 'filled' | 'tonal' | 'outline' | 'text' | 'danger' = 'filled';
    export let size: 'normal' | 'small' = 'normal';
    export let label: string = null;
    export let icon: string = null;
    /** a toggle that is on: Android morphs it to a rounded square, e-ink fills it */
    export let selected = false;
    /** dimmed, not hidden: the layout does not move when it comes back */
    export let disabled = false;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: buttonClass = classes('ui-btn', kind !== 'filled' && kind, size === 'small' && 'small', selected && 'selected', disabled && 'disabled', className);
</script>

<!-- always the same spans: a formatted string whose children come and go breaks the update -->
<label
    class={buttonClass}
    horizontalAlignment="left"
    isUserInteractionEnabled={!disabled}
    lineBreak="end"
    maxLines={1}
    {...$$restProps}
    on:tap={(event) => onTap?.(event)}
    on:longPress={(event) => onLongPress?.(event)}>
    <span fontFamily={$fonts.mdi} text={icon ? icon + (label ? ' ' : '') : ''} />
    <span text={label ?? ''} />
</label>
