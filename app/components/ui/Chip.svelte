<script lang="ts">
    // A filter chip: a glyph and a word that switch something on or off, or run a small action (Download, Rescan). Plain, not glass.
    // On is a fill and a bold label, and on Android a check too (UX rule 4); a hold refines it (rule 3), the caller says so.
    import { fonts } from '~/variables';
    import { classes } from './classes';

    export let label: string;
    export let icon: string = null;
    export let selected = false;
    /** dimmed, not hidden */
    export let disabled = false;
    export let onTap: (event) => void = null;
    export let onLongPress: (event) => void = null;
    let className: string = null;
    export { className as class };

    $: check = selected && __ANDROID__;
</script>

<label
    class={classes('ui-fchip', selected && 'selected', disabled && 'disabled', className)}
    isUserInteractionEnabled={!disabled}
    lineBreak="end"
    maxLines={1}
    {...$$restProps}
    on:tap={(event) => onTap?.(event)}
    on:longPress={(event) => onLongPress?.(event)}
>
    <span fontFamily={$fonts.ph} text={check ? 'ph-check ' : ''} />
    <span fontFamily={$fonts.ph} text={icon ? icon + ' ' : ''} />
    <span text={label} />
</label>
